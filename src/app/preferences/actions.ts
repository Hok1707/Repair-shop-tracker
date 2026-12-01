"use server";

import { cookies } from "next/headers";
import { parsePreferences } from "@/lib/preferences";
import { appOrigin } from "@/lib/env";

export async function savePreferences(form: FormData) {
  const store = await cookies();
  const theme = form.get("theme");
  const locale = form.get("locale");
  const valid = parsePreferences(String(theme ?? ""), String(locale ?? ""));
  const options = { httpOnly: true, secure: appOrigin().startsWith("https:"), sameSite: "lax" as const,
    path: "/", maxAge: 60 * 60 * 24 * 365 };
  if (theme !== null) store.set("repair_theme", valid.theme, options);
  if (locale !== null) store.set("repair_locale", valid.locale, options);
}
