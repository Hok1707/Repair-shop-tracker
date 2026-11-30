import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const newToken = () => randomBytes(32).toString("base64url");
export const validToken = (value: unknown): value is string => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
export const digestToken = (value: string) => createHash("sha256").update(value).digest("hex");
export const sameOrigin = (origin: string | null, configured: string) => Boolean(origin) && origin === configured;
export const customerCsrf = (id: string, token: string, secret: string) =>
  createHmac("sha256", secret).update(JSON.stringify([id, token])).digest("base64url");

export function secureEqual(actual: string | null, expected: string) {
  if (!actual || actual.length !== expected.length) return false;
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
