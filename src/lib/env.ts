export function authConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  return url && key ? { url, key } : null;
}

export function appOrigin() {
  const url = process.env.APP_ORIGIN ?? "http://localhost:3000";
  const origin = new URL(url).origin;
  if (process.env.VERCEL_ENV === "production" && !origin.startsWith("https://")) {
    throw new Error("APP_ORIGIN must use HTTPS in production.");
  }
  return origin;
}

export function staffCookieOptions() {
  return { httpOnly: true, sameSite: "lax" as const, secure: appOrigin().startsWith("https:") };
}
