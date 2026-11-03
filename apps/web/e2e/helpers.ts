import { expect, type Page } from "@playwright/test";

export const DEMO = { email: "admin@faultline.local", password: "faultline-dev-password" };

export async function signIn(
  page: Page,
  email = DEMO.email,
  password = DEMO.password,
  next = "/dashboard",
) {
  await page.goto(`/sign-in?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("button[type=submit]");
  await expect(page).not.toHaveURL(/sign-in/);
}

export const hex32 = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
