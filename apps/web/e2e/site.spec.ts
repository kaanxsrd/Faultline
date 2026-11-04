import { expect, test } from "@playwright/test";

// The public header: current section, docs search and keyboard shortcuts.

test("the header marks the current section", async ({ page }) => {
  await page.goto("/docs/heartbeats");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link", { name: "Heartbeats" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Docs" })).not.toHaveAttribute("aria-current");
});

test("docs search finds a heading and jumps to it", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" });
  await page.keyboard.press("ControlOrMeta+k");
  const dialog = page.getByRole("dialog", { name: "Search docs" });
  await dialog.getByRole("combobox").fill("backups");
  await expect(dialog.getByRole("option").first()).toContainText("Backups");
  await page.keyboard.press("Enter");
  await page.waitForURL(/\/docs\/self-hosting#backups$/);
  await expect(dialog).toBeHidden();
});

test("slash opens search, and it says when nothing matches", async ({ page }) => {
  await page.goto("/docs", { waitUntil: "networkidle" });
  await page.keyboard.press("/");
  const dialog = page.getByRole("dialog", { name: "Search docs" });
  await dialog.getByRole("combobox").fill("qqqzzz");
  await expect(dialog.getByText("Nothing matches")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
