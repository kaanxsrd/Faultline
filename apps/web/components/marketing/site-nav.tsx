"use client";

import { ArrowUpRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { GitHubIcon } from "@/components/icons";
import { buttonClass } from "@/components/ui/button";
import { activeLink, GITHUB_URL, SITE_LINKS } from "@/lib/site";
import { cn } from "@/lib/utils";

/** The header's links, with the current section marked. */
export function SiteNav({ className }: { className?: string }) {
  const active = activeLink(SITE_LINKS, usePathname());
  return (
    <nav aria-label="Main" className={cn("items-center gap-0.5", className)}>
      {SITE_LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={active === link.href ? "page" : undefined}
          className={cn(
            "inline-flex h-8 items-center rounded-md px-3 text-sm whitespace-nowrap transition-colors",
            active === link.href
              ? "bg-accent text-foreground font-medium"
              : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
          )}
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

/** Phones and small tablets: the same links, GitHub and sign-in behind a menu button. */
export function MobileMenu({ signedIn, className }: { signedIn: boolean; className?: string }) {
  const pathname = usePathname();
  // Remember which page the menu was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const active = activeLink(SITE_LINKS, pathname);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className={className}>
      <button
        type="button"
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="site-menu"
        onClick={() => setOpenOn(open ? null : pathname)}
        className="text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md transition-colors"
      >
        {open ? <X className="size-4" /> : <Menu className="size-4" />}
      </button>
      {/* In <body>: the header's backdrop blur would otherwise contain a fixed panel. */}
      {open &&
        createPortal(
          <div
            id="site-menu"
            className="bg-background fixed inset-x-0 top-14 bottom-0 z-30 overflow-y-auto border-t"
          >
            <nav aria-label="Main" className="page-container grid gap-1 py-4">
              {SITE_LINKS.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active === link.href ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center rounded-md px-3 text-base",
                    active === link.href
                      ? "bg-accent text-foreground font-medium"
                      : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
                  )}
                >
                  {link.label}
                </Link>
              ))}
              <a
                href={GITHUB_URL}
                className="text-muted-foreground hover:text-foreground hover:bg-accent/60 flex h-11 items-center gap-2 rounded-md px-3 text-base"
              >
                <GitHubIcon className="size-4" /> GitHub
                <ArrowUpRight className="ml-auto size-4 opacity-60" />
              </a>
              <div className="mt-3 grid gap-2 border-t pt-4">
                {signedIn ? (
                  <Link href="/dashboard" className={buttonClass("default", "lg")}>
                    Dashboard
                  </Link>
                ) : (
                  <>
                    <Link href="/sign-up" className={buttonClass("default", "lg")}>
                      Get started
                    </Link>
                    <Link href="/sign-in" className={buttonClass("outline", "lg")}>
                      Sign in
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>,
          document.body,
        )}
    </div>
  );
}
