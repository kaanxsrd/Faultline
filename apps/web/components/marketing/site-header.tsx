import Link from "next/link";
import { DocsSearch } from "@/components/docs/docs-search";
import { GitHubIcon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { MobileMenu, SiteNav } from "@/components/marketing/site-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui/button";
import { getSession } from "@/lib/session";
import { GITHUB_URL } from "@/lib/site";
import { cn } from "@/lib/utils";

const iconButton =
  "text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md transition-colors";

/**
 * Logo and links on the left, tools and account on the right. Every control is
 * 32px tall and the row shares the page's container, so the logo lines up with
 * the content below it at every width.
 */
export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
      <div className="page-container flex h-14 items-center gap-4">
        <Link href="/" aria-label="Faultline home" className="shrink-0 rounded-md">
          <Logo />
        </Link>
        <span aria-hidden className="bg-border hidden h-5 w-px md:block" />
        <SiteNav className="-ml-3 hidden md:flex" />

        <div className="ml-auto flex items-center gap-1">
          <DocsSearch />
          <a
            href={GITHUB_URL}
            aria-label="Faultline on GitHub"
            className={cn(iconButton, "hidden sm:inline-flex")}
          >
            <GitHubIcon className="size-4" />
          </a>
          <ThemeToggle />
          <span aria-hidden className="bg-border mx-2 hidden h-5 w-px sm:block" />
          {session ? (
            <Link href="/dashboard" className={buttonClass("default", "sm")}>
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className={cn(buttonClass("ghost", "sm"), "hidden sm:inline-flex")}
              >
                Sign in
              </Link>
              <Link href="/sign-up" className={cn(buttonClass("default", "sm"), "ml-1")}>
                Get started
              </Link>
            </>
          )}
          <MobileMenu signedIn={Boolean(session)} className="ml-1 md:hidden" />
        </div>
      </div>
    </header>
  );
}

const FOOTER_LINKS = [
  { href: "/docs", label: "Docs" },
  { href: "/docs/self-hosting", label: "Self-host" },
  { href: "/docs/api", label: "API" },
  { href: "/status/vante", label: "Status" },
];

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="page-container text-muted-foreground flex flex-col gap-5 py-8 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Logo className="text-foreground" />
          <span>GPL-3.0 licensed. Built by Vante.</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-5 gap-y-2">
          {FOOTER_LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="hover:text-foreground">
              {link.label}
            </Link>
          ))}
          <a href={GITHUB_URL} className="hover:text-foreground inline-flex items-center gap-1.5">
            <GitHubIcon className="size-3.5" /> GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
