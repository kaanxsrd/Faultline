import Link from "next/link";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonClass } from "@/components/ui/button";
import { getSession } from "@/lib/session";

export const GITHUB_URL = "https://github.com/kaanxsrd/faultline";

export async function SiteHeader() {
  const session = await getSession();
  return (
    <header className="bg-background/80 sticky top-0 z-30 border-b backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-5">
        <Link href="/">
          <Logo />
        </Link>
        <nav className="text-muted-foreground hidden items-center gap-5 text-sm sm:flex">
          <Link href="/docs" className="hover:text-foreground">
            Docs
          </Link>
          <Link href="/docs/sdk" className="hover:text-foreground">
            SDK
          </Link>
          <Link href="/docs/heartbeats" className="hover:text-foreground">
            Heartbeats
          </Link>
          <Link href="/docs/api" className="hover:text-foreground">
            API
          </Link>
          <a href={GITHUB_URL} className="hover:text-foreground">
            GitHub
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Link
            href="/docs"
            className="text-muted-foreground hover:text-foreground px-2 text-sm sm:hidden"
          >
            Docs
          </Link>
          <ThemeToggle />
          {session ? (
            <Link href="/dashboard" className={buttonClass("default", "sm")}>
              Dashboard
            </Link>
          ) : (
            <>
              <Link href="/sign-in" className={buttonClass("ghost", "sm")}>
                Sign in
              </Link>
              <Link href="/sign-up" className={buttonClass("default", "sm")}>
                Get started
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="text-muted-foreground mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-8 text-sm">
        <div className="flex items-center gap-3">
          <Logo className="text-foreground" />
          <span>GPL-3.0 licensed. Built by Vante.</span>
        </div>
        <nav className="flex gap-5">
          <Link href="/docs" className="hover:text-foreground">
            Docs
          </Link>
          <Link href="/docs/self-hosting" className="hover:text-foreground">
            Self-host
          </Link>
          <Link href="/status/vante" className="hover:text-foreground">
            Status
          </Link>
          <a href={GITHUB_URL} className="hover:text-foreground">
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
