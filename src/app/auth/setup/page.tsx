import { getTranslator } from "@/lib/request-preferences";
import { AuthForm } from "@/components/auth-form";
import { staffSession } from "@/lib/staff";
import { redirect } from "next/navigation";
import { authConfig } from "@/lib/env";
import { hasSetupTicket } from "@/lib/invitation";

export const dynamic = "force-dynamic";

export default async function SetupPage() {
  const { t } = await getTranslator();
  if (!authConfig()) redirect("/sign-in");
  const { userId } = await staffSession(false);
  if (!await hasSetupTicket(userId)) redirect("/sign-in?invitation=invalid");
  return <main className="auth-shell"><section className="card stack">
    <h1>{t("Set your password")}</h1><AuthForm mode="setup" />
  </section></main>;
}
