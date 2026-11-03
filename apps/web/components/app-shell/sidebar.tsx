"use client";

import {
  Activity,
  Bell,
  Bug,
  ChevronsUpDown,
  Globe,
  LayoutGrid,
  LogOut,
  Plus,
  Settings,
  SlidersHorizontal,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export interface ShellProject {
  slug: string;
  name: string;
  openIssues: number;
  downMonitors: number;
}

function NavLink({
  href,
  icon: Icon,
  children,
  active,
  badge,
  badgeTone = "neutral",
}: {
  href: string;
  icon: typeof Bug;
  children: ReactNode;
  active: boolean;
  badge?: number;
  badgeTone?: "neutral" | "down";
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors",
        active
          ? "bg-accent text-foreground font-medium"
          : "text-muted-foreground hover:text-foreground hover:bg-accent/60",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="flex-1 truncate">{children}</span>
      {badge ? (
        <span
          className={cn(
            "rounded px-1.5 font-mono text-[10px] leading-4",
            badgeTone === "down" ? "bg-down/15 text-down" : "bg-muted text-muted-foreground",
          )}
        >
          {badge}
        </span>
      ) : null}
    </Link>
  );
}

export function Sidebar(props: SidebarProps) {
  // Keyed on the path so the phone menu closes after each navigation.
  const pathname = usePathname();
  return (
    <>
      <aside className="bg-card/40 hidden h-full w-60 shrink-0 flex-col border-r md:flex">
        <SidebarContent {...props} />
      </aside>
      <details
        key={pathname}
        className="bg-background group fixed inset-x-0 top-0 z-40 border-b shadow-sm md:hidden"
      >
        <summary className="flex h-12 cursor-pointer list-none items-center justify-between px-4">
          <Logo />
          <span className="text-muted-foreground text-sm group-open:hidden">Menu</span>
          <span className="text-muted-foreground hidden text-sm group-open:inline">Close</span>
        </summary>
        <div className="flex max-h-[80dvh] flex-col overflow-y-auto border-t">
          <SidebarContent {...props} />
        </div>
      </details>
    </>
  );
}

interface SidebarProps {
  org: { slug: string; name: string };
  orgs: { slug: string; name: string }[];
  projects: ShellProject[];
  user: { name: string; email: string };
}

function SidebarContent({ org, orgs, projects, user }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const parts = pathname.split("/").filter(Boolean);
  const current = projects.find((p) => p.slug === parts[1]) ?? null;
  const section = parts[2] ?? "";
  const base = current ? `/${org.slug}/${current.slug}` : "";

  return (
    <>
      <div className="hidden h-14 items-center border-b px-4 md:flex">
        <Link href={`/${org.slug}`}>
          <Logo />
        </Link>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        <details className="group relative mb-4">
          <summary className="hover:bg-accent flex cursor-pointer list-none items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm">
            <span className="bg-primary/15 text-primary flex size-5 items-center justify-center rounded text-[11px] font-semibold">
              {org.name.slice(0, 1).toUpperCase()}
            </span>
            <span className="flex-1 truncate font-medium">{org.name}</span>
            <ChevronsUpDown className="text-muted-foreground size-3.5" />
          </summary>
          <div className="bg-card absolute inset-x-0 top-full z-20 mt-1 rounded-md border p-1 shadow-lg">
            {orgs.map((o) => (
              <Link
                key={o.slug}
                href={`/${o.slug}`}
                className="hover:bg-accent block rounded px-2 py-1.5 text-sm"
              >
                {o.name}
              </Link>
            ))}
            <Link
              href="/onboarding"
              className="text-muted-foreground hover:bg-accent flex items-center gap-2 rounded px-2 py-1.5 text-sm"
            >
              <Plus className="size-3.5" /> New organization
            </Link>
          </div>
        </details>

        <nav className="grid gap-0.5">
          <NavLink href={`/${org.slug}`} icon={LayoutGrid} active={parts.length === 1}>
            Overview
          </NavLink>
        </nav>

        <div className="text-muted-foreground mt-5 mb-1.5 flex items-center justify-between px-2.5 text-[11px] font-medium tracking-wide uppercase">
          Projects
          <Link
            href={`/${org.slug}/new`}
            aria-label="New project"
            className="hover:text-foreground"
          >
            <Plus className="size-3.5" />
          </Link>
        </div>
        <nav className="grid gap-0.5">
          {projects.map((p) => (
            <div key={p.slug}>
              <Link
                href={`/${org.slug}/${p.slug}/issues`}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm",
                  current?.slug === p.slug
                    ? "text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    p.downMonitors ? "bg-down" : p.openIssues ? "bg-late" : "bg-up",
                  )}
                />
                <span className="truncate">{p.name}</span>
              </Link>
              {current?.slug === p.slug && (
                <div className="mt-0.5 mb-2 ml-3 grid gap-0.5 border-l pl-2">
                  <NavLink
                    href={`${base}/issues`}
                    icon={Bug}
                    active={section === "issues"}
                    badge={p.openIssues}
                  >
                    Issues
                  </NavLink>
                  <NavLink
                    href={`${base}/monitors`}
                    icon={Activity}
                    active={section === "monitors"}
                    badge={p.downMonitors}
                    badgeTone="down"
                  >
                    Monitors
                  </NavLink>
                  <NavLink href={`${base}/alerts`} icon={Bell} active={section === "alerts"}>
                    Alerts
                  </NavLink>
                  <NavLink
                    href={`${base}/status-page`}
                    icon={Globe}
                    active={section === "status-page"}
                  >
                    Status page
                  </NavLink>
                  <NavLink
                    href={`${base}/settings`}
                    icon={SlidersHorizontal}
                    active={section === "settings"}
                  >
                    Settings
                  </NavLink>
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t p-3">
        <NavLink href={`/${org.slug}/settings`} icon={Settings} active={parts[1] === "settings"}>
          Organization
        </NavLink>
        <div className="mt-2 flex items-center gap-2 px-1">
          <div className="bg-muted flex size-7 items-center justify-center rounded-full text-xs font-semibold">
            {user.name.slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium">{user.name}</div>
            <div className="text-muted-foreground truncate text-[11px]">{user.email}</div>
          </div>
          <ThemeToggle />
          <button
            type="button"
            aria-label="Sign out"
            onClick={async () => {
              await authClient.signOut();
              router.push("/");
            }}
            className="text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md"
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </div>
    </>
  );
}
