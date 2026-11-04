export const GITHUB_URL = "https://github.com/kaanxsrd/faultline";

export interface SiteLink {
  href: string;
  label: string;
}

/** The marketing and docs header's navigation. */
export const SITE_LINKS: SiteLink[] = [
  { href: "/docs", label: "Docs" },
  { href: "/docs/sdk", label: "SDK" },
  { href: "/docs/heartbeats", label: "Heartbeats" },
  { href: "/docs/api", label: "API" },
];

/**
 * The link that matches a path best: the longest href that is the path or a
 * parent of it, so /docs/sdk marks "SDK" and not "Docs" as well.
 */
export function activeLink(links: SiteLink[], pathname: string): string | null {
  let best: string | null = null;
  for (const { href } of links) {
    if (pathname === href || pathname.startsWith(`${href}/`)) {
      if (!best || href.length > best.length) best = href;
    }
  }
  return best;
}
