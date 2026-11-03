/**
 * Regenerates the README and docs images in docs/assets from a running
 * instance with the demo data loaded:
 *
 *   bun run db:seed && bun run --cwd apps/web start   # in one terminal
 *   bun run readme:images                              # in another
 *
 * Needs Playwright with Chromium and ImageMagick (`magick` or `convert`) for WebP.
 */
import { mkdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { $ } from "bun";
import { type BrowserContext, chromium, type Page } from "playwright";

const BASE = process.env.APP_URL ?? "http://localhost:3000";
const EMAIL = "admin@faultline.local";
const PASSWORD = "faultline-dev-password";
const ROOT = path.resolve(import.meta.dir, "..");
const OUT = path.join(ROOT, "docs/assets");
const TMP = path.join(ROOT, ".screenshots");

const require = createRequire(path.join(ROOT, "apps/web/package.json"));
const fonts = path.join(path.dirname(require.resolve("geist/package.json")), "dist/fonts");

type Theme = "light" | "dark";

async function toWebp(png: string, name: string, width: number) {
  const out = path.join(OUT, `${name}.webp`);
  const magick =
    (await $`command -v magick`.nothrow().quiet()).exitCode === 0 ? "magick" : "convert";
  await $`${magick} ${png} -resize ${width}x -quality 86 -define webp:method=6 ${out}`.quiet();
  console.log(`  docs/assets/${name}.webp`);
}

async function context(theme: Theme, width = 1440, height = 900): Promise<BrowserContext> {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 2,
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  await ctx.addInitScript((t) => localStorage.setItem("theme", t), theme);
  return ctx;
}

async function signIn(page: Page) {
  await page.goto(`${BASE}/sign-in?next=/vante`);
  await page.fill("#email", EMAIL);
  await page.fill("#password", PASSWORD);
  await page.click("button[type=submit]");
  await page.waitForURL(`${BASE}/vante`);
}

async function shot(
  page: Page,
  url: string,
  name: string,
  opts: { full?: boolean; width?: number; clipHeight?: number } = {},
) {
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(TMP, `${name}.png`);
  const viewport = page.viewportSize();
  await page.screenshot({
    path: png,
    ...(opts.clipHeight && viewport
      ? { clip: { x: 0, y: 0, width: viewport.width, height: opts.clipHeight } }
      : {}),
    fullPage: opts.full ?? false,
  });
  await toWebp(png, name, opts.width ?? 2000);
}

async function element(page: Page, url: string, selector: string, name: string, width = 1400) {
  await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(TMP, `${name}.png`);
  // Pad the element's box: its cards hang past its edges on purpose.
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`${selector} not found on ${url}`);
  const pad = 48;
  await page.screenshot({
    path: png,
    clip: {
      x: box.x - pad,
      y: box.y - pad,
      width: box.width + pad * 2,
      height: box.height + pad * 2,
    },
  });
  await toWebp(png, name, width);
}

async function template(
  file: string,
  theme: Theme,
  name: string,
  size: { width: number; height: number },
) {
  const ctx = await context(theme, size.width, size.height);
  const page = await ctx.newPage();
  const html = (await Bun.file(path.join(import.meta.dir, "readme", file)).text()).replace(
    "THEME",
    theme,
  );
  const dir = path.join(TMP, "tpl");
  await mkdir(dir, { recursive: true });
  await Bun.write(path.join(dir, file), html);
  await Bun.write(
    path.join(dir, "base.css"),
    Bun.file(path.join(import.meta.dir, "readme/base.css")),
  );
  await Bun.write(
    path.join(dir, "geist-sans.woff2"),
    Bun.file(path.join(fonts, "geist-sans/Geist-Variable.woff2")),
  );
  await Bun.write(
    path.join(dir, "geist-mono.woff2"),
    Bun.file(path.join(fonts, "geist-mono/GeistMono-Variable.woff2")),
  );
  await page.goto(`file://${path.join(dir, file)}`);
  await page.evaluate(() => document.fonts.ready);
  const png = path.join(TMP, `${name}.png`);
  await page.screenshot({ path: png });
  await toWebp(png, name, size.width * 1.25);
  await ctx.close();
}

await rm(TMP, { recursive: true, force: true });
await mkdir(TMP, { recursive: true });
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch();

console.log("Banners and diagrams");
for (const theme of ["light", "dark"] as const) {
  await template("banner.html", theme, `banner-${theme}`, { width: 1600, height: 520 });
  await template("flow.html", theme, `flow-${theme}`, { width: 1600, height: 640 });
}

console.log("Marketing and docs");
{
  const ctx = await context("dark");
  const page = await ctx.newPage();
  await shot(page, "/", "screenshot-home", { clipHeight: 900 });
  await shot(page, "/docs/heartbeats", "screenshot-docs", { clipHeight: 900 });
  await element(page, "/", "section .relative.mx-auto.w-full.max-w-xl", "alerts", 1200);
  await ctx.close();
}

console.log("Dashboard");
{
  const ctx = await context("dark");
  const page = await ctx.newPage();
  await signIn(page);
  await shot(page, "/vante", "screenshot-overview");
  await shot(page, "/vante/bots/issues", "screenshot-issues");
  await shot(page, "/vante/bots/issues/VANTE-1", "screenshot-issue");
  await shot(page, "/vante/bots/monitors", "screenshot-monitors");
  await shot(page, "/vante/bots/monitors/model-training", "screenshot-monitor");
  await shot(page, "/vante/bots/alerts", "screenshot-alerts");
  await ctx.close();
}

console.log("Status page");
{
  const ctx = await context("light", 1100, 1000);
  const page = await ctx.newPage();
  await shot(page, "/status/vante", "screenshot-status-light", { full: true, width: 1600 });
  await ctx.close();
}

console.log("Phones");
{
  // Screens at phone size, then framed side by side.
  const dir = path.join(TMP, "tpl");
  await mkdir(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: 366, height: 820 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: "dark",
    reducedMotion: "reduce",
  });
  await ctx.addInitScript(() => localStorage.setItem("theme", "dark"));
  const page = await ctx.newPage();
  await signIn(page);
  for (const [url, name] of [
    ["/vante/bots/issues", "phone-issues"],
    ["/vante/bots/monitors/model-training", "phone-monitor"],
    ["/status/vante", "phone-status"],
  ] as const) {
    await page.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(dir, `${name}.png`) });
  }
  await ctx.close();
  await template("phones.html", "dark", "screenshot-mobile", { width: 1600, height: 980 });
}

await browser.close();
await rm(TMP, { recursive: true, force: true });
console.log("Done.");
