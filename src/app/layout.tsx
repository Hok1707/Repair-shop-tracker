import type { Metadata } from "next";
import Link from "next/link";
import { LocaleProvider, PreferenceControls } from "@/components/preference-controls";
import { getPreferences } from "@/lib/request-preferences";
import { translator } from "@/lib/messages";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Repair Desk", template: "%s · Repair Desk" },
  description: "Track repairs, review quotes, and know when to pick up your device.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, theme } = await getPreferences();
  const t = translator(locale);
  return <html lang={locale} data-theme={theme}><body>
    <a className="skip" href="#main-content">{t("Skip to content")}</a>
    <header className="masthead"><div className="shell masthead-inner">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true">R</span>Repair Desk</Link>
      <PreferenceControls theme={theme} locale={locale} />
    </div></header>
    <div id="main-content" tabIndex={-1}><LocaleProvider locale={locale}>{children}</LocaleProvider></div>
  </body></html>;
}
