import type { Locale } from "./preferences";
import { translator } from "./messages";

export function buildRepairShareMessage(locale: Locale, link: string) {
  return translator(locale)("You can check your repair here:") + "\n" + link;
}
