import { expect, test } from "@playwright/test";

for (const width of [320, 1280]) {
  test(`the entry page and tracking errors fit at ${width}px`, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Every repair, in view." })).toBeVisible();
    await expect(page.getByRole("link", { name: "Staff sign in" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await page.screenshot({ path: info.outputPath(`entry-${width}.png`) });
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
