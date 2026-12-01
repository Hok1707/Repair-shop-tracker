"use client";

import { createContext, useContext, type ReactNode } from "react";
import { savePreferences } from "@/app/preferences/actions";
import type { Locale, Theme } from "@/lib/preferences";
import { translator } from "@/lib/messages";

const LocaleContext = createContext<Locale>("en");

export function LocaleProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useTranslator() {
  const locale = useContext(LocaleContext);
  return { locale, t: translator(locale) };
}

export function PreferenceControls({ theme, locale }: { theme: Theme; locale: Locale }) {
  const t = translator(locale);
  return <form action={savePreferences} className="preference-controls">
    <label><span className="sr-only">{t("Theme")}</span>
      <select name="theme" key={theme} defaultValue={theme} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        <option value="system">{t("System theme")}</option>
        <option value="light">{t("Light")}</option>
        <option value="dark">{t("Dark")}</option>
      </select>
    </label>
    <label><span className="sr-only">{t("Language")}</span>
      <select name="locale" key={locale} defaultValue={locale} onChange={(event) => event.currentTarget.form?.requestSubmit()}>
        <option value="en" lang="en">English</option>
        <option value="km" lang="km">ខ្មែរ</option>
      </select>
    </label>
    <noscript><button type="submit" className="secondary">{t("Save preferences")}</button></noscript>
  </form>;
}
