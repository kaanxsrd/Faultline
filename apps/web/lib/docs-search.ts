export interface DocsIndexEntry {
  /** Page path, plus `#anchor` for a heading. */
  href: string;
  /** The page's title, from the docs navigation. */
  page: string;
  /** The navigation group the page sits in. */
  group: string;
  /** The heading, or the page title for the page itself. */
  title: string;
  /** A sentence or two of text to search and show under the result. */
  text: string;
}

const isPage = (e: DocsIndexEntry) => !e.href.includes("#");

/**
 * Ranks docs entries for a query. Every word has to appear somewhere; a word in
 * the heading counts most, then in the page's title, then in the text. Ties keep
 * the order of the docs, and an empty query lists the pages.
 */
export function searchDocs(entries: DocsIndexEntry[], query: string, limit = 8): DocsIndexEntry[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return entries.filter(isPage);
  const scored: { entry: DocsIndexEntry; score: number }[] = [];
  for (const entry of entries) {
    const title = entry.title.toLowerCase();
    const page = entry.page.toLowerCase();
    const text = entry.text.toLowerCase();
    let score = isPage(entry) ? 2 : 0;
    for (const t of terms) {
      if (title.startsWith(t) || new RegExp(`\\W${escapeRegExp(t)}`).test(title)) score += 10;
      else if (title.includes(t)) score += 6;
      else if (page.includes(t)) score += 3;
      else if (text.includes(t)) score += 1;
      else {
        score = -1;
        break;
      }
    }
    if (score > 0) scored.push({ entry, score });
  }
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((s) => s.entry);
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
