import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { signOut } from "@/app/auth/actions";
import { authConfig } from "@/lib/env";
import { staffSession } from "@/lib/staff";

export const dynamic = "force-dynamic";

export default async function MfaPage() {
  if (!authConfig()) redirect("/sign-in");
  const { client } = await staffSession(false);
  const { data } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data?.currentLevel === "aal2") redirect("/staff");
  const factors = await client.auth.mfa.listFactors();
  return <main className="auth-shell"><section className="card stack">
    <h1>Verify your sign-in</h1><p className="muted">Use an authenticator app to protect your shop.</p>
    <AuthForm mode="mfa" factor={factors.data?.totp[0]?.id} />
    <form action={signOut}><button className="quiet">Sign out</button></form>
  </section></main>;
}
