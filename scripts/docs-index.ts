/**
 * Builds the search index behind the docs search (⌘K) from the MDX pages:
 * one entry per page and one per `##` heading, linking to the heading's anchor.
 *
 *   bun run docs:index          # rewrite apps/web/lib/docs-index.json
 *
 * scripts/docs-index.test.ts fails when the checked-in index is stale.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DOCS_NAV } from "../apps/web/lib/docs-nav";
import type { DocsIndexEntry } from "../apps/web/lib/docs-search";

const ROOT = path.resolve(import.meta.dir, "..");
const DOCS_DIR = path.join(ROOT, "apps/web/app/docs");
export const INDEX_FILE = path.join(ROOT, "apps/web/lib/docs-index.json");

/** Markdown inline syntax and JSX tags → the plain text a reader sees. */
export function plain(md: string): string {
  return md
    .replace(/<[^>]+>/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__|\*|_)(\S(?:.*?\S)?)\1/g, "$2")
    .replace(/\s+/g, " ")
    .trim();
}

/** The anchor rehype-slug (github-slugger) gives a heading. */
export function slug(text: string, seen: Map<string, number>): string {
  const base = text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\p{Pc} -]/gu, "")
    .replace(/ /g, "-");
  const n = seen.get(base) ?? 0;
  seen.set(base, n + 1);
  return n ? `${base}-${n}` : base;
}

/** The first prose paragraph after a position: no code, lists, tables or components. */
function firstParagraph(lines: string[]): string {
  let fence = false;
  const para: string[] = [];
  for (const line of lines) {
    if (line.startsWith("```")) {
      fence = !fence;
      if (para.length) break;
      continue;
    }
    if (fence) continue;
    const t = line.trim();
    if (!t) {
      if (para.length) break;
      continue;
    }
    if (/^(#|[-*|>]|\d+\.\s|<|export |import )/.test(t)) {
      if (para.length) break;
      continue;
    }
    para.push(t);
  }
  const text = plain(para.join(" "));
  return text.length > 180 ? `${text.slice(0, 177).replace(/\s+\S*$/, "")}…` : text;
}

function fileFor(href: string): string {
  const rel = href.replace(/^\/docs\/?/, "");
  return path.join(DOCS_DIR, rel, "page.mdx");
}

export function buildDocsIndex(): DocsIndexEntry[] {
  const entries: DocsIndexEntry[] = [];
  for (const group of DOCS_NAV) {
    for (const item of group.items) {
      const lines = readFileSync(fileFor(item.href), "utf8").split(/\r?\n/);
      const h1 = lines.findIndex((l) => l.startsWith("# "));
      entries.push({
        href: item.href,
        page: item.title,
        group: group.title,
        title: item.title,
        text: firstParagraph(lines.slice(h1 + 1)),
      });
      const seen = new Map<string, number>();
      let fence = false;
      lines.forEach((line, i) => {
        if (line.startsWith("```")) fence = !fence;
        if (fence) return;
        const m = line.match(/^(#{1,3}) (.+)$/);
        if (!m?.[1] || !m[2]) return;
        const title = plain(m[2]);
        const anchor = slug(title, seen);
        if (m[1] !== "##") return;
        entries.push({
          href: `${item.href}#${anchor}`,
          page: item.title,
          group: group.title,
          title,
          text: firstParagraph(lines.slice(i + 1)),
        });
      });
    }
  }
  return entries;
}

if (import.meta.main) {
  writeFileSync(INDEX_FILE, `${JSON.stringify(buildDocsIndex(), null, 2)}\n`);
  Bun.spawnSync(["bunx", "biome", "format", "--write", INDEX_FILE], { cwd: ROOT });
  console.log(`Wrote ${path.relative(ROOT, INDEX_FILE)}`);
}
