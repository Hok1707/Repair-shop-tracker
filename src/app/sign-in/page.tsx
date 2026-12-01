import { getTranslator } from "@/lib/request-preferences";
import { AuthForm } from "@/components/auth-form";
import { authConfig } from "@/lib/env";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ invitation?: string }> }) {
  const { t } = await getTranslator();
  const { invitation } = await searchParams;
  return <main className="auth-shell"><section className="card stack sign-in-card">
    <header className="stack"><h1>{t("Staff sign in")}</h1><p className="muted">{t("New to Repair Desk? Open your shop invitation first.")}</p></header>
    {invitation === "invalid" && <p role="alert" className="error">{t("This invitation is unavailable. Ask the shop owner for a new link.")}</p>}
    {authConfig() ? <AuthForm mode="signin" /> : <p role="status" className="notice">{t("Staff access opens once Supabase is configured.")}</p>}
  </section></main>;
}
