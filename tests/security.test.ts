import { expect, it } from "vitest";
import { customerCsrf, digestToken, newToken, validToken, sameOrigin } from "../src/lib/customer-security";

it("generates opaque 32-byte URL-safe links and stable digests", () => {
  const first = newToken();
  expect(validToken(first)).toBe(true);
  expect(newToken()).not.toBe(first);
  expect(digestToken(first)).toMatch(/^[a-f0-9]{64}$/);
  expect(validToken("short")).toBe(false);
});

it("binds a decision CSRF token to its job and bearer cookie", () => {
  expect(customerCsrf("one", "session", "key")).not.toBe(customerCsrf("two", "session", "key"));
  expect(customerCsrf("one", "session", "key")).not.toBe(customerCsrf("one", "other", "key"));
});

it("accepts only the configured origin for mutations", () => {
  expect(sameOrigin("https://repairs.example", "https://repairs.example")).toBe(true);
  expect(sameOrigin("https://other.example", "https://repairs.example")).toBe(false);
  expect(sameOrigin(null, "https://repairs.example")).toBe(false);
});
