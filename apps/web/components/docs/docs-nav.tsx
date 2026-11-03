"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DOCS_NAV } from "@/lib/docs-nav";
import { cn } from "@/lib/utils";

export function DocsNav() {
  const pathname = usePathname();
  return (
    <nav className="grid gap-6 text-sm">
      {DOCS_NAV.map((group) => (
        <div key={group.title}>
          <div className="text-muted-foreground mb-2 px-3 text-[11px] font-medium tracking-wide uppercase">
            {group.title}
          </div>
          <ul className="grid gap-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    "block rounded-md px-3 py-1.5 transition-colors",
                    pathname === item.href
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
                  )}
                >
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function DocsPager() {
  const pathname = usePathname();
  const flat = DOCS_NAV.flatMap((g) => g.items);
  const i = flat.findIndex((x) => x.href === pathname);
  const prev = i > 0 ? flat[i - 1] : undefined;
  const next = i >= 0 && i < flat.length - 1 ? flat[i + 1] : undefined;
  return (
    <div className="mt-16 grid grid-cols-2 gap-4 border-t pt-6 text-sm">
      <div>
        {prev && (
          <Link
            href={prev.href}
            className="hover:border-primary/40 block rounded-lg border px-4 py-3"
          >
            <div className="text-muted-foreground text-xs">Previous</div>
            <div className="font-medium">{prev.title}</div>
          </Link>
        )}
      </div>
      <div className="text-right">
        {next && (
          <Link
            href={next.href}
            className="hover:border-primary/40 block rounded-lg border px-4 py-3"
          >
            <div className="text-muted-foreground text-xs">Next</div>
            <div className="font-medium">{next.title}</div>
          </Link>
        )}
      </div>
    </div>
  );
}

/** Phones: the same navigation behind a toggle above the article. */
export function MobileDocsNav() {
  const pathname = usePathname();
  const current = DOCS_NAV.flatMap((g) => g.items).find((x) => x.href === pathname);
  return (
    <details key={pathname} className="group bg-card rounded-lg border md:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-sm">
        <span>
          <span className="text-muted-foreground">Docs / </span>
          <span className="font-medium">{current?.title ?? "Contents"}</span>
        </span>
        <span className="text-muted-foreground transition-transform group-open:rotate-180">▾</span>
      </summary>
      <div className="border-t px-1 py-3">
        <DocsNav />
      </div>
    </details>
  );
}
