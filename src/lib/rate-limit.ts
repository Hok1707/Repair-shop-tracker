import "server-only";
import { createHmac } from "node:crypto";
import { serviceClient } from "./supabase";

export function rateBucket(action: string, scope: string, identity: string) {
  const secret = process.env.CUSTOMER_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Rate-limit secret unavailable.");
  return `${action}:${scope}:${createHmac("sha256", secret).update(identity).digest("hex")}`;
}

export function callerBucket(headers: Pick<Headers, "get">, action: string) {
  const address = process.env.VERCEL ? headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  return rateBucket(action, "caller", address || "unknown");
}

export async function checkRateLimit(bucket: string, limit: number) {
  try {
    const { data, error } = await serviceClient().rpc("consume_rate", { p_bucket: bucket, p_limit: limit });
    return error ? "unavailable" : data === true ? "allowed" : "limited";
  } catch {
    return "unavailable";
  }
}
