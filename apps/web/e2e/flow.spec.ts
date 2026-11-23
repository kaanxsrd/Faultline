import { expect, test } from "@playwright/test";
import { hex32, signIn } from "./helpers";

// One new account walks through the product: onboarding, an error, triage,
// a monitor with real pings, an alert channel, an API token and a status page.
test.describe
  .serial("a new account", () => {
    const email = `e2e-${Date.now()}@faultline.test`;
    const password = "correct-horse-battery";
    let org = "";
    let key = "";

    test("signs up and gets a DSN", async ({ page }) => {
      await page.goto("/sign-up", { waitUntil: "networkidle" });
      await page.fill("#name", "E2E");
      await page.fill("#email", email);
      await page.fill("#password", password);
      await page.click("button[type=submit]");
      await page.waitForURL(/onboarding/);
      await page.fill("#orgName", `E2E ${Date.now()}`);
      await page.fill("#projectName", "Bot");
      await page.click("button[type=submit]");
      await page.waitForURL(/\/bot\/settings\?welcome=1/);
      org = new URL(page.url()).pathname.split("/")[1] ?? "";
      const dsn = await page.locator("code", { hasText: "flp_" }).first().innerText();
      key = new URL(dsn).username;
      expect(key).toMatch(/^flp_/);
    });

    test("groups events into one issue and resolves it", async ({ page, request }) => {
      const event = () => ({
        id: hex32(),
        timestamp: new Date().toISOString(),
        exception: {
          type: "TypeError",
          value: "Cannot read properties of null (reading 'roles')",
          frames: [
            { file: "src/commands/promote.ts", function: "resolveTarget", line: 41, inApp: true },
          ],
        },
        tags: { bot: "mainframe", command: "promote" },
      });
      const res = await request.post("/api/v1/ingest", {
        headers: { "x-faultline-key": key },
        data: { events: [event(), event(), event()] },
      });
      expect(res.status()).toBe(202);
      expect((await res.json()).issues).toEqual(["BOT-1", "BOT-1", "BOT-1"]);

      const bad = await request.post("/api/v1/ingest", {
        headers: { "x-faultline-key": "flp_nope" },
        data: event(),
      });
      expect(bad.status()).toBe(401);

      await signIn(page, email, password);
      await page.goto(`/${org}/bot/issues`);
      await expect(page.getByText("Cannot read properties of null")).toBeVisible();
      await page.goto(`/${org}/bot/issues/BOT-1`);
      await expect(page.getByRole("heading", { level: 1 })).toContainText("TypeError");
      await expect(page.getByText("resolveTarget").first()).toBeVisible();
      await page.getByRole("button", { name: "Resolve" }).click();
      await expect(page.getByRole("button", { name: "Unresolve" })).toBeVisible();
    });

    test("resolves and reopens several issues from the list", async ({ page, request }) => {
      const event = (type: string) => ({
        id: hex32(),
        timestamp: new Date().toISOString(),
        exception: {
          type,
          value: `${type} in a scheduled job`,
          frames: [{ file: "src/jobs/sweep.ts", function: "sweep", line: 7, inApp: true }],
        },
      });
      const res = await request.post("/api/v1/ingest", {
        headers: { "x-faultline-key": key },
        data: { events: [event("RangeError"), event("SyntaxError")] },
      });
      expect((await res.json()).issues).toEqual(["BOT-2", "BOT-3"]);

      await signIn(page, email, password, `/${org}/bot/issues`);
      await page.getByRole("checkbox", { name: "Select all issues" }).check();
      await expect(page.getByText("2 selected")).toBeVisible();
      await page.getByRole("button", { name: "Resolve", exact: true }).click();
      await expect(page.getByText("Nothing is broken")).toBeVisible();

      await page.goto(`/${org}/bot/issues?status=resolved`);
      await page.getByRole("checkbox", { name: "Select BOT-2" }).check();
      await page.getByRole("button", { name: "Reopen" }).click();
      await expect(page.getByRole("status")).toHaveText("Reopened 1 issue");
      await page.goto(`/${org}/bot/issues`);
      await expect(page.getByText("RangeError in a scheduled job")).toBeVisible();
    });

    test("creates a cron monitor and tracks pings", async ({ page, request }) => {
      await signIn(page, email, password);
      await page.goto(`/${org}/bot/monitors/new`);
      await page.fill("#name", "Weekly training");
      await page.fill("#slug", "weekly-training");
      await page.getByRole("button", { name: "Cron expression" }).click();
      await page.fill("input[name=cron]", "0 3 * * 1");
      await page.selectOption("select[name=timezone]", "Europe/Istanbul");
      await page.getByRole("button", { name: "Create monitor" }).click();
      await page.waitForURL(/monitors\/weekly-training/);
      await expect(page.getByText("Mondays at 03:00 (Europe/Istanbul)").first()).toBeVisible();

      expect((await request.get(`/hb/${key}/weekly-training/start`)).status()).toBe(200);
      expect(
        (await request.post(`/hb/${key}/weekly-training/3`, { data: "upload failed" })).status(),
      ).toBe(200);
      expect((await request.get(`/hb/${key}/weekly-training/bogus`)).status()).toBe(400);
      expect((await request.get("/hb/flm_unknown")).status()).toBe(404);
      await page.reload();
      await expect(page.getByText("The last run reported a failure.")).toBeVisible();

      await request.get(`/hb/${key}/weekly-training`);
      await page.reload();
      await expect(page.getByText("The last run reported a failure.")).toBeHidden();
    });

    test("limits pings per monitor, counted in Postgres", async ({ request }) => {
      // 60 a minute per monitor; the previous test already used a few.
      let limited: Awaited<ReturnType<typeof request.get>> | null = null;
      for (let i = 0; i < 70 && !limited; i++) {
        const res = await request.get(`/hb/${key}/weekly-training`);
        if (res.status() === 429) limited = res;
        else expect(res.status()).toBe(200);
      }
      expect(limited).not.toBeNull();
      expect(await limited?.text()).toBe("too many pings\n");
      expect(Number(limited?.headers()["retry-after"])).toBeGreaterThan(0);
      expect(limited?.headers().ratelimit).toMatch(/"heartbeat";r=0/);
    });

    test("adds an alert channel, a token and a status page", async ({ page, request }) => {
      await signIn(page, email, password);
      await page.goto(`/${org}/bot/alerts`);
      await page.getByRole("button", { name: "Signed webhook" }).click();
      await page.fill("#ch-name", "receiver");
      await page.fill("#ch-url", "https://example.com/faultline");
      await page.getByRole("button", { name: "Add channel" }).click();
      await expect(page.getByText("Channel added")).toBeVisible();

      await page.goto(`/${org}/settings`);
      await page.fill("input[name=name]", "e2e");
      await page.getByText("Can resolve and mute", { exact: true }).click();
      await page.getByRole("button", { name: "Create token" }).click();
      const token = await page.locator("code", { hasText: "fla_" }).innerText();
      const auth = { authorization: `Bearer ${token}` };
      const issues = await request.get("/api/v1/projects/bot/issues?status=all", { headers: auth });
      // Every issue so far, whatever the order: BOT-1, then the two from the bulk-actions test.
      const shortIds = (await issues.json()).issues.map((i: { shortId: string }) => i.shortId);
      expect(shortIds.sort()).toEqual(["BOT-1", "BOT-2", "BOT-3"]);
      const muted = await request.patch("/api/v1/projects/bot/issues/BOT-1", {
        headers: auth,
        data: { status: "muted", mutedForSeconds: 3600 },
      });
      expect((await muted.json()).issue.status).toBe("muted");
      const put = await request.put("/api/v1/projects/bot/monitors/backup", {
        headers: auth,
        data: { name: "Backup", scheduleKind: "interval", intervalSeconds: 3600, isPublic: true },
      });
      expect(put.status()).toBe(201);

      const slug = `e2e-${Date.now()}`;
      await page.goto(`/${org}/bot/status-page`);
      await page.getByText("Published", { exact: true }).click();
      await page.fill("#statusSlug", slug);
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByText("Saved.")).toBeVisible();
      await page.goto(`/status/${slug}`);
      await expect(page.getByText("Backup")).toBeVisible();
      const json = await request.get(`/api/v1/status/${slug}`);
      expect((await json.json()).components[0].slug).toBe("backup");
    });
  });
