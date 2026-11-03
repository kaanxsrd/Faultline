export interface DocsLink {
  href: string;
  title: string;
}

export const DOCS_NAV: { title: string; items: DocsLink[] }[] = [
  {
    title: "Start",
    items: [
      { href: "/docs", title: "Getting started" },
      { href: "/docs/discord-bots", title: "Discord bots" },
    ],
  },
  {
    title: "Errors",
    items: [
      { href: "/docs/sdk", title: "SDK reference" },
      { href: "/docs/grouping", title: "Grouping and issues" },
    ],
  },
  {
    title: "Jobs",
    items: [
      { href: "/docs/heartbeats", title: "Heartbeat monitors" },
      { href: "/docs/cli", title: "CLI" },
    ],
  },
  {
    title: "Tell people",
    items: [
      { href: "/docs/alerts", title: "Alerts" },
      { href: "/docs/status-pages", title: "Status pages" },
    ],
  },
  {
    title: "Reference",
    items: [
      { href: "/docs/api", title: "REST API" },
      { href: "/docs/self-hosting", title: "Self-hosting" },
    ],
  },
];
