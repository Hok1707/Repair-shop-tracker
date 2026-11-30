import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Repair Desk", template: "%s · Repair Desk" },
  description: "Track repairs, review quotes, and know when to pick up your device.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>
    <a className="skip" href="#main-content">Skip to content</a>
    <header className="masthead"><div className="shell masthead-inner">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true">R</span>Repair Desk</Link>
    </div></header>
    <div id="main-content" tabIndex={-1}>{children}</div>
  </body></html>;
}
