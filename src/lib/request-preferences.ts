import "server-only";
import { cookies } from "next/headers";
import { parsePreferences } from "./preferences";
import { translator } from "./messages";

export async function getPreferences() {
  const store = await cookies();
  return parsePreferences(store.get("repair_theme")?.value, store.get("repair_locale")?.value);
}

export async function getTranslator() {
  const { locale } = await getPreferences();
  return { locale, t: translator(locale) };
}
