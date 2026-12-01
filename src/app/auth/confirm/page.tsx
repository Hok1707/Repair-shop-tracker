import { getTranslator } from "@/lib/request-preferences";
import { InviteForm } from "@/components/invite-form";

export default async function ConfirmInvitePage() {
  const { t } = await getTranslator();
  return <main className="auth-shell"><section className="card stack">
    <h1>{t("Join your repair shop")}</h1><InviteForm />
  </section></main>;
}
