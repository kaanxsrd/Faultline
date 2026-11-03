import { expect, type Page } from "@playwright/test";

export const DEMO = { email: "admin@faultline.local", password: "faultline-dev-password" };

export async function signIn(
  page: Page,
  email = DEMO.email,
  password = DEMO.password,
  next = "/dashboard",
) {
  // Sign-in is rate limited (a few attempts per 10 seconds), and the suite signs in often:
  // if the limit answers, wait it out and try again.
  for (let attempt = 0; attempt < 3; attempt++) {
    await page.goto(`/sign-in?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle" });
    await page.fill("#email", email);
    await page.fill("#password", password);
    await page.click("button[type=submit]");
    const limited = page.getByText("Too many attempts");
    const outcome = await Promise.race([
      page.waitForURL((url) => !url.pathname.startsWith("/sign-in")).then(() => "ok" as const),
      limited.waitFor().then(() => "limited" as const),
    ]);
    if (outcome === "ok") return;
    await page.waitForTimeout(10_000);
  }
  await expect(page).not.toHaveURL(/sign-in/);
}

export const hex32 = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
