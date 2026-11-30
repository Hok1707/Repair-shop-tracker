import { expect, test } from "@playwright/test";

const email = process.env.PILOT_TEST_EMAIL;
const password = process.env.PILOT_TEST_PASSWORD;
const secret = process.env.PILOT_TEST_TOTP_SECRET;
test.skip(!email || !password || !secret, "Requires a local Supabase synthetic owner with an enrolled TOTP factor.");

// This fixture runs only against a disposable local shop with synthetic data.
test("staff issues a quote, customer approves, and staff revokes tracking", async ({ page, browser }, info) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("Authenticator code").fill(await totp(secret!));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("heading", { name: "Repairs", exact: true })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.locator(".jobs-mobile")).not.toBeVisible();
  await page.screenshot({ path: info.outputPath("staff-dashboard-1280.png"), animations: "disabled" });
  await page.setViewportSize({ width: 320, height: 900 });
  await expect(page.locator(".jobs-desktop")).not.toBeVisible();
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("dialog", { name: "Staff navigation" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Menu" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("staff-dashboard-320.png"), animations: "disabled" });
  await page.getByRole("link", { name: "New repair" }).click();
  await page.getByLabel("Customer name").fill("Synthetic Browser Fixture");
  await page.getByLabel("Phone or email").fill("fixture@example.test");
  await page.getByLabel("Device make").fill("Test");
  await page.getByLabel("Device model").fill("Phone");
  await page.getByLabel("Reported issue", { exact: false }).fill("Synthetic intake");
  await page.getByRole("button", { name: "Create repair" }).click();
  await expect(page.getByRole("heading", { name: "Test Phone" })).toBeVisible();
  await page.getByLabel("Scope of work").fill("Replace the screen");
  await page.getByLabel("Total").fill("45.00");
  await page.getByRole("button", { name: "Issue quote", exact: true }).click();
  await expect(page.getByText("Version 1", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Generate tracking link" }).click();
  const link = await page.getByLabel("Private tracking link").inputValue();
  const context = await browser.newContext();
  try {
    const customer = await context.newPage();
    await customer.goto(link);
    await expect(customer.getByRole("heading", { name: "Repair quote" })).toBeVisible();
    await expect(customer.getByText("fixture@example.test")).toHaveCount(0);
    const trackingPath = new URL(link).pathname;
    const credentials = await (await customer.request.get(trackingPath + "/details")).json();
    const [parallel] = await Promise.all([
      customer.request.post(trackingPath + "/quote", {
        headers: { Origin: new URL(link).origin, "x-csrf-token": credentials.csrf },
        data: { version: 1, decision: "approved" },
      }),
      customer.getByRole("button", { name: "Approve quote" }).click(),
    ]);
    expect(parallel.ok()).toBe(true);
    await expect(customer.getByRole("status")).toHaveText("Quote approved.");
    await page.reload();
    await expect(page.getByText("Quote approved by link holder", { exact: true })).toHaveCount(1);
    await page.getByLabel("Next status").selectOption("in_repair");
    await page.getByRole("button", { name: "Update status" }).click();
    await expect(page.getByText("In repair", { exact: true }).first()).toBeVisible();
    await page.getByRole("button", { name: "Revoke link" }).click();
    await expect(page.getByText("Tracking link revoked.")).toBeVisible();
    await expect(page.getByLabel("Private tracking link")).toHaveCount(0);
    await customer.reload();
    await expect(customer.getByText("This repair link is unavailable.")).toBeVisible();
  } finally { await context.close(); }
});

async function totp(secret: string) {
  const { createHmac } = await import("node:crypto");
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const character of secret.toUpperCase().replace(/[\s=]/g, "")) {
    const value = alphabet.indexOf(character);
    if (value < 0) throw new Error("Use a Base32 TOTP secret.");
    bits += value.toString(2).padStart(5, "0");
  }
  const key = Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", key).update(counter).digest();
  const index = digest[digest.length - 1] & 15;
  return ((digest.readUInt32BE(index) & 0x7fffffff) % 1_000_000).toString().padStart(6, "0");
}
