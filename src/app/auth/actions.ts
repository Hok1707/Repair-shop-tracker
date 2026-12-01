"use server";

import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { appOrigin, authConfig } from "@/lib/env";
import { sameOrigin } from "@/lib/customer-security";
import { setupCookie, createSetupTicket, hasSetupTicket } from "@/lib/invitation";
import { staffSession } from "@/lib/staff";
import { staffClient } from "@/lib/supabase";
import { callerBucket, checkRateLimit, rateBucket } from "@/lib/rate-limit";

export type AuthState = { error?: string; secret?: string; factor?: string };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const client = await staffClient();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || email.length > 254 || !password || password.length > 256) return { error: "Enter your email and password." };
  try {
    if (await checkRateLimit(callerBucket(await headers(), "sign-in"), 30) !== "allowed"
      || await checkRateLimit(rateBucket("sign-in", "account", email.toLowerCase()), 10) !== "allowed") {
      return { error: "Too many attempts. Try again in a moment." };
    }
  } catch {
    return { error: "Sign-in failed. Check your email and password and try again." };
  }
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) return { error: "Sign-in failed. Check your email and password and try again." };
  redirect("/staff");
}

export async function signOut() {
  const client = await staffClient();
  await client.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function acceptInvite(_: AuthState, form: FormData): Promise<AuthState> {
  if (!authConfig() || (process.env.CUSTOMER_SESSION_SECRET?.length ?? 0) < 32) {
    return { error: "Invitation setup is unavailable. Contact the shop owner." };
  }
  const token = String(form.get("token") ?? "");
  if (!sameOrigin((await headers()).get("origin"), appOrigin()) || !/^[a-zA-Z0-9_-]{30,256}$/.test(token)) {
    return { error: "This invitation is unavailable. Ask the shop owner for a new link." };
  }
  const client = await staffClient();
  const { error, data } = await client.auth.verifyOtp({ type: "invite", token_hash: token });
  if (error || !data.user || !data.session) return { error: "This invitation is unavailable. Ask the shop owner for a new link." };
  const store = await cookies();
  store.set(setupCookie, createSetupTicket(data.user.id), {
    httpOnly: true, secure: appOrigin().startsWith("https:"), sameSite: "strict", path: "/", maxAge: 600,
  });
  redirect("/auth/setup");
}

export async function setPassword(_: AuthState, form: FormData): Promise<AuthState> {
  const { client, userId } = await staffSession(false);
  if (!await hasSetupTicket(userId)) return { error: "Open your invitation email to set your password." };
  const password = String(form.get("password") ?? "");
  if (password.length < 12 || password.length > 72) return { error: "Choose a password between 12 and 72 characters." };
  const { error } = await client.auth.updateUser({ password });
  if (error) return { error: "Could not set your password. Try a new password or contact the shop owner." };
  (await cookies()).delete(setupCookie);
  redirect("/mfa");
}

export async function enrollMfa(previous: AuthState, form: FormData): Promise<AuthState> {
  const { client } = await staffSession(false);
  if (form.has("code")) {
    const factorId = String(form.get("factor") ?? "");
    const code = String(form.get("code") ?? "").trim();
    if (/^\d{6}$/.test(code)) {
      const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code });
      if (!error) redirect("/staff");
    }
    return { factor: factorId, secret: previous.secret, error: "That code did not match. Try the current code from your authenticator." };
  }

  const { data, error } = await client.auth.mfa.listFactors();
  const existing = data?.totp[0];
  if (existing) return { factor: existing.id };
  if (error) return { error: "Could not load your authenticator settings." };
  for (const factor of data.all) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await client.auth.mfa.unenroll({ factorId: factor.id });
    }
  }
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "Repair shop tracker" });
  if (enrolled.error) return { error: "Could not set up an authenticator. Please try again." };
  return { secret: enrolled.data.totp.secret, factor: enrolled.data.id };
}
