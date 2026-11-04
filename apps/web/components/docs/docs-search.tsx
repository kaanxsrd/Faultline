"use client";

import { CornerDownLeft, FileText, Hash, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import index from "@/lib/docs-index.json";
import { type DocsIndexEntry, searchDocs } from "@/lib/docs-search";
import { cn } from "@/lib/utils";

const ENTRIES = index as DocsIndexEntry[];

function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
  );
}

/** A search button for the header; ⌘K, Ctrl+K or / opens the dialog from anywhere. */
export function DocsSearch() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [mac, setMac] = useState(true);
  const results = useMemo(() => searchDocs(ENTRIES, query), [query]);

  const open = useCallback(() => {
    if (dialog.current?.open) return;
    setQuery("");
    setCursor(0);
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  const close = () => dialog.current?.close();
  const go = (entry: DocsIndexEntry | undefined) => {
    if (!entry) return;
    close();
    router.push(entry.href);
  };

  useEffect(() => {
    setMac(/mac|iphone|ipad/i.test(navigator.userAgent));
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      } else if (e.key === "/" && !isTyping(e.target) && !dialog.current?.open) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Keep the highlighted result in view while moving with the arrow keys.
  useEffect(() => {
    document.getElementById(`${listId}-${cursor}`)?.scrollIntoView({ block: "nearest" });
  }, [cursor, listId]);

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="Search docs"
        className="text-muted-foreground hover:text-foreground hover:bg-accent lg:bg-muted/50 lg:hover:bg-accent inline-flex h-8 items-center gap-2 rounded-md transition-colors max-lg:w-8 max-lg:justify-center lg:w-52 lg:border lg:pr-1.5 lg:pl-2.5"
      >
        <Search className="size-4 shrink-0" />
        <span className="hidden flex-1 text-left text-sm lg:inline">Search docs…</span>
        <kbd className="bg-background hidden rounded border px-1.5 font-sans text-[11px] leading-5 lg:inline">
          {mac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>

      <dialog
        ref={dialog}
        aria-label="Search docs"
        onClick={(e) => e.target === dialog.current && close()}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const step = e.key === "ArrowDown" ? 1 : -1;
            setCursor((c) => (c + step + results.length) % Math.max(results.length, 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            go(results[cursor]);
          }
        }}
        className="bg-card text-foreground backdrop:bg-background/70 m-auto mt-[12dvh] w-[calc(100%-2rem)] max-w-xl overflow-hidden rounded-xl border p-0 shadow-2xl backdrop:backdrop-blur-sm"
      >
        <div className="flex items-center gap-3 border-b px-4">
          <Search className="text-muted-foreground size-4 shrink-0" />
          <input
            ref={input}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            placeholder="Search the docs"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={results.length ? `${listId}-${cursor}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            className="placeholder:text-muted-foreground h-12 flex-1 bg-transparent text-base outline-none focus-visible:outline-none sm:text-sm"
          />
          <kbd className="text-muted-foreground hidden rounded border px-1.5 text-[11px] leading-5 sm:inline">
            Esc
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="text-muted-foreground px-4 py-10 text-center text-sm">
            Nothing matches “{query}”.
          </p>
        ) : (
          <div
            id={listId}
            role="listbox"
            aria-label="Results"
            className="grid max-h-[min(24rem,60dvh)] gap-0.5 overflow-y-auto p-1.5"
          >
            {results.map((r, i) => {
              const heading = r.href.includes("#");
              return (
                <Link
                  key={r.href}
                  id={`${listId}-${i}`}
                  href={r.href}
                  role="option"
                  aria-selected={i === cursor}
                  tabIndex={-1}
                  onMouseMove={() => setCursor(i)}
                  onClick={close}
                  className={cn(
                    "flex items-start gap-3 rounded-md px-3 py-2.5",
                    i === cursor && "bg-accent",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded border",
                      i === cursor ? "text-primary border-primary/30" : "text-muted-foreground",
                    )}
                  >
                    {heading ? <Hash className="size-3.5" /> : <FileText className="size-3.5" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-muted-foreground block text-[11px]">
                      {r.group}
                      {heading && ` / ${r.page}`}
                    </span>
                    <span className="block truncate text-sm font-medium">{r.title}</span>
                    {r.text && (
                      <span className="text-muted-foreground mt-0.5 line-clamp-1 text-xs">
                        {r.text}
                      </span>
                    )}
                  </span>
                  {i === cursor && (
                    <CornerDownLeft className="text-muted-foreground mt-1 size-3.5 shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        )}

        <div className="text-muted-foreground hidden items-center gap-4 border-t px-4 py-2 text-[11px] sm:flex">
          <span>
            <kbd className="font-sans">↑↓</kbd> to move
          </span>
          <span>
            <kbd className="font-sans">↵</kbd> to open
          </span>
          <span className="ml-auto">{ENTRIES.length} sections indexed</span>
        </div>
      </dialog>
    </>
  );
}
