import { expect, type Page, test } from "@playwright/test";
import { signIn } from "./helpers";

// Phone-width checks against the demo data (bun run db:seed).

async function expectNoHorizontalScroll(page: Page, path: string) {
  await page.goto(path, { waitUntil: "networkidle" });
  const { scroll, width } = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    width: window.innerWidth,
  }));
  expect(scroll, `${path} scrolls sideways`).toBeLessThanOrEqual(width);
}

const PUBLIC = [
  "/",
  "/docs",
  "/docs/api",
  "/docs/heartbeats",
  "/sign-in",
  "/sign-up",
  "/status/vante",
];
const DASHBOARD = [
  "/vante",
  "/vante/bots/issues",
  "/vante/bots/issues/VANTE-1",
  "/vante/bots/monitors",
  "/vante/bots/monitors/model-training",
  "/vante/bots/monitors/new",
  "/vante/bots/alerts",
  "/vante/bots/status-page",
  "/vante/bots/settings",
  "/vante/settings",
];

test("public pages fit a phone", async ({ page }) => {
  for (const path of PUBLIC) await expectNoHorizontalScroll(page, path);
});

test("dashboard pages fit a phone", async ({ page }) => {
  await signIn(page);
  for (const path of DASHBOARD) await expectNoHorizontalScroll(page, path);
});

test("the phone menu navigates and closes", async ({ page }) => {
  await signIn(page, undefined, undefined, "/vante/bots/issues");
  await page.getByText("Menu", { exact: true }).click();
  const menu = page.locator("details[open]");
  await menu.getByRole("link", { name: "Monitors" }).click();
  await page.waitForURL(/\/vante\/bots\/monitors$/);
  await expect(page.locator("details[open]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Monitors" })).toBeVisible();
});

test("the site menu navigates and closes", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.locator("#site-menu").getByRole("link", { name: "Heartbeats" }).click();
  await page.waitForURL(/\/docs\/heartbeats$/);
  await expect(page.locator("#site-menu")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();
});

test("the docs menu works on a phone", async ({ page }) => {
  await page.goto("/docs");
  await page.getByText("Docs /").click();
  await page.getByRole("link", { name: "CLI" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "CLI" })).toBeVisible();
});
