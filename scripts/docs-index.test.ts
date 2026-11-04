import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { searchDocs } from "../apps/web/lib/docs-search";
import { buildDocsIndex, INDEX_FILE, plain, slug } from "./docs-index";

describe("docs search index", () => {
  test("is up to date with the docs (run `bun run docs:index`)", () => {
    expect(JSON.parse(readFileSync(INDEX_FILE, "utf8"))).toEqual(buildDocsIndex());
  });

  test("anchors match rehype-slug", () => {
    const seen = new Map<string, number>();
    expect(slug("init(options)", seen)).toBe("initoptions");
    expect(slug("capture(error, context?)", seen)).toBe("captureerror-context");
    expect(slug("1. Create a project", seen)).toBe("1-create-a-project");
    expect(slug("A /status command", seen)).toBe("a-status-command");
    expect(slug("Issues", seen)).toBe("issues");
    expect(slug("Issues", seen)).toBe("issues-1");
  });

  test("strips inline markdown", () => {
    expect(plain("Use **`faultline run`** with [cron](/docs/cli) <Callout>")).toBe(
      "Use faultline run with cron",
    );
  });
});

describe("docs search", () => {
  const index = buildDocsIndex();

  test("an empty query lists the pages", () => {
    const pages = searchDocs(index, "  ");
    expect(pages.length).toBe(10);
    expect(pages.every((p) => !p.href.includes("#"))).toBe(true);
  });

  test("ranks a heading match first", () => {
    expect(searchDocs(index, "flush")[0]?.href).toBe("/docs/sdk#flushtimeoutms");
    expect(searchDocs(index, "backups")[0]?.href).toBe("/docs/self-hosting#backups");
  });

  test("needs every word to match", () => {
    expect(searchDocs(index, "discord webhook").length).toBeGreaterThan(0);
    expect(searchDocs(index, "discord zzzqx")).toEqual([]);
  });
});
