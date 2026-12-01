import { getTranslator } from "@/lib/request-preferences";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { createRepair } from "../../actions";

export default async function NewRepairPage({ params }: { params: Promise<{ shopId: string }> }) {
  const { t } = await getTranslator();
  const { shopId } = await params;
  return <main className="repair-dashboard repair-intake">
    <Link className="job-link" href={`/staff/${shopId}/jobs`}>{t("Back to repairs")}</Link>
    <header className="repair-hero"><h1>{t("New repair")}</h1></header>
    <section className="card">
      <ActionForm action={createRepair.bind(null, shopId)} label={t("Create repair")}>
        <fieldset className="intake-fields">
          <legend>{t("Customer")}</legend>
          <label>{t("Customer name")}<input name="customerName" required maxLength={100} /></label>
          <label>{t("Phone or email")}<input name="contact" required maxLength={150} /></label>
        </fieldset>
        <fieldset className="intake-fields">
          <legend>{t("Device")}</legend>
          <label>{t("Device make")}<input name="make" required maxLength={80} /></label>
          <label>{t("Device model")}<input name="model" required maxLength={80} /></label>
          <label className="intake-full">{t("Reported issue · staff only")}<textarea name="issue" required maxLength={1000} /></label>
        </fieldset>
      </ActionForm>
    </section>
  </main>;
}
