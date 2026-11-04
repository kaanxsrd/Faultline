"use client";

import { BellOff, Check, ChevronDown, RotateCcw, X } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { updateIssuesStatus } from "@/app/[org]/[project]/actions";
import { Button } from "@/components/ui/button";

type Status = "unresolved" | "resolved" | "muted";

const MUTES = [
  { label: "for 1 hour", seconds: 3600 },
  { label: "for 1 day", seconds: 86_400 },
  { label: "for 7 days", seconds: 604_800 },
  { label: "until unmuted", seconds: 0 },
];

interface Selection {
  ids: string[];
  selected: Set<string>;
  toggle: (id: string, range: boolean) => void;
  setAll: (on: boolean) => void;
  clear: () => void;
  org: string;
  project: string;
}

const SelectionContext = createContext<Selection | null>(null);

function useSelection() {
  const ctx = useContext(SelectionContext);
  if (!ctx) throw new Error("IssueSelection is missing");
  return ctx;
}

/**
 * Holds which issues of the list are ticked. The rows stay server-rendered;
 * only the checkboxes and the header read this.
 */
export function IssueSelection({
  ids,
  org,
  project,
  children,
}: {
  ids: string[];
  org: string;
  project: string;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const last = useRef<string | null>(null);
  // The list refreshes live; forget issues that have left it (resolved elsewhere, filtered out).
  const selected = new Set([...picked].filter((id) => ids.includes(id)));

  const toggle = (id: string, range: boolean) => {
    setPicked((prev) => {
      const next = new Set([...prev].filter((x) => ids.includes(x)));
      const on = !next.has(id);
      const from = last.current ? ids.indexOf(last.current) : -1;
      const to = ids.indexOf(id);
      // Shift-click ticks (or unticks) everything between the last click and this one.
      const span =
        range && from >= 0 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
      for (const x of span) {
        if (on) next.add(x);
        else next.delete(x);
      }
      return next;
    });
    last.current = id;
  };

  return (
    <SelectionContext.Provider
      value={{
        ids,
        selected,
        toggle,
        setAll: (on) => setPicked(on ? new Set(ids) : new Set()),
        clear: () => setPicked(new Set()),
        org,
        project,
      }}
    >
      {children}
    </SelectionContext.Provider>
  );
}

export function IssueCheckbox({ id, label }: { id: string; label: string }) {
  const { selected, toggle } = useSelection();
  return (
    <input
      type="checkbox"
      aria-label={`Select ${label}`}
      checked={selected.has(id)}
      onChange={() => undefined}
      onClick={(e) => toggle(id, e.shiftKey)}
      className="accent-primary size-4 cursor-pointer"
    />
  );
}

/** The column titles, or the bulk actions while anything is selected. */
export function IssueListHeader({ children }: { children: ReactNode }) {
  const { ids, selected, setAll, clear, org, project } = useSelection();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const all = useRef<HTMLInputElement>(null);
  const count = selected.size;
  const some = count > 0 && count < ids.length;

  useEffect(() => {
    if (all.current) all.current.indeterminate = some;
  }, [some]);

  // Say what happened for a few seconds after the selection clears.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 4000);
    return () => clearTimeout(t);
  }, [message]);

  const set = (status: Status, seconds?: number) =>
    start(async () => {
      const n = await updateIssuesStatus(org, project, [...selected], status, seconds);
      const verb = { resolved: "Resolved", muted: "Muted", unresolved: "Reopened" }[status];
      setMessage(`${verb} ${n} issue${n === 1 ? "" : "s"}`);
      clear();
    });

  return (
    <div className="text-muted-foreground hidden h-11 items-center border-b text-xs font-medium sm:flex">
      <div className="flex w-12 shrink-0 justify-center">
        <input
          ref={all}
          type="checkbox"
          aria-label={count === ids.length ? "Deselect all issues" : "Select all issues"}
          checked={count > 0 && count === ids.length}
          onChange={(e) => setAll(e.target.checked)}
          className="accent-primary size-4 cursor-pointer"
        />
      </div>
      {count === 0 ? (
        message ? (
          <div role="status" className="text-foreground flex flex-1 items-center gap-2 pr-5">
            <Check className="text-up size-3.5" /> {message}
          </div>
        ) : (
          children
        )
      ) : (
        <div className="flex flex-1 items-center gap-2 pr-3">
          <span className="text-foreground mr-2 tabular-nums">{count} selected</span>
          <Button size="sm" disabled={pending} onClick={() => set("resolved")}>
            <Check /> Resolve
          </Button>
          <details className="relative">
            <summary
              aria-disabled={pending}
              className="hover:bg-accent bg-background inline-flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-md border px-3 text-xs font-medium"
            >
              <BellOff className="size-3.5" /> Mute <ChevronDown className="size-3" />
            </summary>
            <div className="bg-card absolute left-0 z-20 mt-1 w-44 rounded-md border p-1 shadow-lg">
              {MUTES.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  disabled={pending}
                  onClick={(e) => {
                    e.currentTarget.closest("details")?.removeAttribute("open");
                    set("muted", m.seconds || undefined);
                  }}
                  className="text-foreground hover:bg-accent block w-full rounded px-2 py-1.5 text-left text-sm font-normal"
                >
                  Mute {m.label}
                </button>
              ))}
            </div>
          </details>
          <Button size="sm" variant="outline" disabled={pending} onClick={() => set("unresolved")}>
            <RotateCcw /> Reopen
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label="Clear selection"
            disabled={pending}
            onClick={clear}
            className="ml-auto"
          >
            <X />
          </Button>
        </div>
      )}
    </div>
  );
}
