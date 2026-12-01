import { expect, test } from "@playwright/test";

for (const width of [320, 1280]) {
  test(`the entry page and tracking errors fit at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Every repair, in view." })).toBeVisible();
    const signIn = page.getByRole("link", { name: "Staff sign in" });
    await expect(signIn).toBeVisible();
    await expect(signIn).toHaveAttribute("href", "/sign-in");
    const preview = page.getByRole("region", { name: "Sample customer view" });
    await expect(preview.getByText("Next update by", { exact: true })).toBeVisible();
    await expect(preview.getByText("Approved", { exact: true })).toBeVisible();
    await expect(page.getByRole("region", { name: "From intake to pickup" }).getByRole("listitem")).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`entry-${width}.png`), fullPage: true });
    await page.goto("/track/3a010629-2a20-4d3e-8fb8-5deb1211c5ec");
    await expect(page.getByText("This repair link is unavailable.")).toBeVisible();
    expect((await page.request.get("/track/3a010629-2a20-4d3e-8fb8-5deb1211c5ec/details")).headers()["cache-control"]).toContain("no-store");
    await page.screenshot({ path: info.outputPath(`unavailable-${width}.png`) });
  });
}

test("a revised quote shows paused work and can be approved with reduced motion", async ({ page }, info) => {
  const id = "3a010629-2a20-4d3e-8fb8-5deb1211c5ec";
  const updated = { status: "in_repair", nextUpdateBy: "2026-11-30T12:00:00Z", timeZone: "Asia/Phnom_Penh", updates: [] };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 900 });
  await page.route(`**/track/${id}/details`, (route) => route.fulfill({ json: {
    job: { ...updated, quote: { version: 2, scope: "Replace display", amount_minor: 4500, currency: "USD", decision: null } },
    csrf: "fixture",
  } }));
  await page.route(`**/track/${id}/quote`, (route) => route.fulfill({ json: { decision: "approved" } }));
  await page.goto(`/track/${id}`);
  await expect(page.getByRole("heading", { name: "Waiting for quote approval." })).toBeVisible();
  await expect(page.getByText("Next update by")).toBeVisible();
  const headings = page.getByRole("main").getByRole("heading", { level: 2 });
  await expect(headings).toHaveText(["Repair quote", "Repair progress"]);
  await expect(page.getByRole("button", { name: "Decline quote" })).toBeVisible();
  await page.getByRole("button", { name: "Approve quote" }).focus();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Decline quote" })).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({ path: info.outputPath("customer-pending-320.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: info.outputPath("customer-pending-1280.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Approve quote" }).click();
  await expect(page.getByRole("status")).toHaveText("Quote approved.");
});

test("a staff invitation is presented before it is accepted", async ({ page }) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.method()));
  await page.goto("/auth/confirm#synthetic-invitation-token-for-browser-test");
  await expect(page.getByRole("button", { name: "Accept invitation" })).toBeVisible();
  expect(requests).not.toContain("POST");
  expect(new URL(page.url()).hash).toBe("");
});

test("dark and Khmer preferences persist and the system theme follows the device", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  const document = page.locator("html");
  await expect(document).toHaveAttribute("data-theme", "system");
  const systemBackground = await page.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor);
  await page.getByLabel("Theme", { exact: true }).selectOption("light");
  await expect(document).toHaveAttribute("data-theme", "light");
  await expect.poll(() => page.locator("body").evaluate((body) => getComputedStyle(body).backgroundColor)).not.toBe(systemBackground);
  await page.getByLabel("Theme", { exact: true }).selectOption("dark");
  await expect(document).toHaveAttribute("data-theme", "dark");
  await page.getByLabel("Language", { exact: true }).selectOption("km");
  await expect(document).toHaveAttribute("lang", "km");
  await page.reload();
  await expect(document).toHaveAttribute("lang", "km");
  await expect(document).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("link", { name: "បុគ្គលិកចូលប្រើ" })).toBeVisible();
  expect(await page.evaluate(() => window.document.documentElement.scrollWidth)).toBe(320);
  await page.screenshot({ path: info.outputPath("landing-khmer-dark.png"), fullPage: true });
  await page.getByRole("link", { name: "បុគ្គលិកចូលប្រើ" }).click();
  await expect(page.getByRole("heading", { name: "បុគ្គលិកចូលប្រើ" })).toBeVisible();
});
