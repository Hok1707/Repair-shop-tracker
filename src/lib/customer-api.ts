import "server-only";
import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { customerCsrf, digestToken, sameOrigin, secureEqual, validToken } from "./customer-security";
import { appOrigin } from "./env";
import { isId, type CustomerJob } from "./repair";
import { serviceClient } from "./supabase";

export const customerCookie = "repair_link";
export const privateResponse = (payload: object, status = 200) => NextResponse.json(payload, {
  status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" },
});
export const missingLink = () => privateResponse({ error: "This repair link is unavailable." }, 404);
export const unavailable = () => privateResponse({ error: "Could not load the repair. Try again shortly." }, 503);

function sessionSecret() {
  const secret = process.env.CUSTOMER_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("CUSTOMER_SESSION_SECRET must be at least 32 characters.");
  return secret;
}

async function rateLimited(bucket: string, limit: number) {
  const { data, error } = await serviceClient().rpc("consume_rate", { p_bucket: bucket, p_limit: limit });
  if (error) throw new Error("Rate meter unavailable.");
  if (data) return null;
  const response = privateResponse({ error: "Too many requests. Try again in a moment." }, 429);
  response.headers.set("Retry-After", "60");
  return response;
}

function callerBucket(request: Request, action: string) {
  const address = process.env.VERCEL ? request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() : "local";
  const caller = createHmac("sha256", sessionSecret()).update(address || "unknown").digest("hex");
  return `${action}:caller:${caller}`;
}

async function checkLink(jobId: string, token: string) {
  const { data, error } = await serviceClient().rpc("customer_link_valid", { p_job: jobId, p_digest: digestToken(token) });
  if (error) throw new Error("Could not check the repair link.");
  return data === true;
}

async function getSmallJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json" || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 2048) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const body: unknown = JSON.parse(text + decoder.decode());
    return body && typeof body === "object" && !Array.isArray(body) ? body as Record<string, unknown> : null;
  } catch { return null; }
}

async function load(jobId: string, token: string) {
  const { data, error } = await serviceClient().rpc("customer_job", { p_job: jobId, p_digest: digestToken(token) });
  if (error) throw new Error("Could not load the repair.");
  return data as CustomerJob | null;
}

export async function customerDetails(request: NextRequest, jobId: string) {
  const token = request.cookies.get(customerCookie)?.value;
  if (!isId(jobId) || !validToken(token)) return missingLink();
  try {
    const job = await load(jobId, token);
    return job ? privateResponse({ job, csrf: customerCsrf(jobId, token, sessionSecret()) }) : missingLink();
  } catch { return unavailable(); }
}

export async function exchangeCustomerLink(request: Request, jobId: string) {
  if (!sameOrigin(request.headers.get("origin"), appOrigin()) || !isId(jobId)) return missingLink();
  try {
    const body = await getSmallJson(request);
    if (!validToken(body?.token)) return missingLink();
    const limited = await rateLimited(callerBucket(request, "exchange"), 40);
    if (limited) return limited;
    if (!await checkLink(jobId, body.token)) return missingLink();
    const jobLimit = await rateLimited(`exchange:repair:${jobId}`, 60);
    if (jobLimit) return jobLimit;
    const response = privateResponse({ ok: true });
    response.cookies.set(customerCookie, body.token, {
      httpOnly: true, secure: appOrigin().startsWith("https:"), sameSite: "strict",
      path: `/track/${jobId}`, maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch { return unavailable(); }
}

export async function decideCustomerQuote(request: NextRequest, jobId: string) {
  const token = request.cookies.get(customerCookie)?.value;
  if (!isId(jobId) || !validToken(token)) return missingLink();
  if (!sameOrigin(request.headers.get("origin"), appOrigin())) return privateResponse({ error: "Please reopen the repair page and try again." }, 403);
  try {
    const csrf = customerCsrf(jobId, token, sessionSecret());
    if (!secureEqual(request.headers.get("x-csrf-token"), csrf)) return privateResponse({ error: "Please reopen the repair page and try again." }, 403);
    const body = await getSmallJson(request);
    const version = body?.version;
    const decision = body?.decision;
    if (typeof version !== "number" || !Number.isInteger(version) || version < 1 || version > 2147483647 || (decision !== "approved" && decision !== "declined")) {
      return privateResponse({ error: "Choose a valid quote decision." }, 400);
    }
    const limited = await rateLimited(callerBucket(request, "decision"), 40);
    if (limited) return limited;
    if (!await checkLink(jobId, token)) return missingLink();
    const jobLimit = await rateLimited(`decision:repair:${jobId}`, 60);
    if (jobLimit) return jobLimit;
    const { data, error } = await serviceClient().rpc("customer_decide", {
      p_job: jobId, p_digest: digestToken(token), p_version: version, p_decision: decision,
    });
    if (error) return unavailable();
    if (data === "invalid_link") return missingLink();
    if (data === "conflict") return privateResponse({ error: "This quote changed. Review the current quote before replying." }, 409);
    return data === "recorded" || data === "already_recorded" ? privateResponse({ decision }) : unavailable();
  } catch { return unavailable(); }
}
