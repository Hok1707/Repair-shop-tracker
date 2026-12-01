export type Theme = "system" | "light" | "dark";
export type Locale = "en" | "km";

export function parsePreferences(theme?: string, locale?: string): { theme: Theme; locale: Locale } {
  return { theme: theme === "light" || theme === "dark" ? theme : "system", locale: locale === "km" ? "km" : "en" };
}
