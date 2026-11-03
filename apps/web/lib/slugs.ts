import { slugify } from "@faultline/core";

/** Slugs the dashboard's top-level routes use; an organization cannot take them. */
export const RESERVED_SLUGS = new Set([
  "api",
  "app",
  "admin",
  "dashboard",
  "docs",
  "hb",
  "healthz",
  "invite",
  "new",
  "onboarding",
  "settings",
  "sign-in",
  "sign-up",
  "status",
  "static",
  "_next",
  "favicon.ico",
  "icon.svg",
  "robots.txt",
  "readme",
  "pricing",
  "changelog",
]);

/** "Vante bots" → "VANTE": the prefix of issue ids. */
export function shortPrefixFor(name: string) {
  const letters = slugify(name).replace(/-/g, "").replace(/^\d+/, "").toUpperCase();
  return letters.slice(0, 5) || "APP";
}
