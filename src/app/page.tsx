import { getTranslator } from "@/lib/request-preferences";
import Link from "next/link";

export default async function Home() {
  const { t } = await getTranslator();
  return <main className="shell landing">
    <div className="landing-hero">
      <div className="hero-copy">
        <h1>{t("Every repair,")}<br />{t("in view.")}</h1>
        <p>{t("Log repairs, send quotes, and give each customer one link to check what’s next.")}</p>
        <Link href="/sign-in" className="primary">{t("Staff sign in")}</Link>
      </div>
      <section className="hero-preview" aria-label={t("Sample customer view")}>
        <div className="preview-top"><span>{t("Sample customer view")}</span><span className="preview-dot" aria-hidden="true" /></div>
        <div className="preview-card">
          <h2>{t("Your repair is underway.")}</h2>
          <ol className="preview-stages" aria-label={t("Sample repair progress")}>
            <li>{t("Received")}</li><li aria-current="step">{t("In repair")}</li><li>{t("Ready")}</li>
          </ol>
          <dl className="preview-facts">
            <div><dt>{t("Next update by")}</dt><dd>{t("Tomorrow, 3:00 PM")}</dd></div>
            <div><dt>{t("Repair quote")}</dt><dd className="pill">{t("Approved")}</dd></div>
          </dl>
        </div>
      </section>
    </div>
    <section className="landing-workflow" aria-labelledby="landing-workflow-title">
      <h2 id="landing-workflow-title">{t("From intake to pickup")}</h2>
      <ol className="landing-steps">
        <li><h3>{t("Log a repair")}</h3><p>{t("Record the device, reported issue, and customer contact.")}</p></li>
        <li><h3>{t("Send a quote")}</h3><p>{t("Share a private link where the customer can approve the quote.")}</p></li>
        <li><h3>{t("Keep the customer updated")}</h3><p>{t("Set the next update deadline and let them know when it’s ready.")}</p></li>
      </ol>
    </section>
  </main>;
}
