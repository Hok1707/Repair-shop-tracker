import { AuthForm } from "@/components/auth-form";
import { authConfig } from "@/lib/env";

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ invitation?: string }> }) {
  const { invitation } = await searchParams;
  return <main className="auth-shell"><section className="card stack">
    <h1>Staff sign in</h1><p className="muted">Use your shop invitation to get started.</p>
    {invitation === "invalid" && <p role="alert" className="error">This invitation is unavailable. Ask the shop owner for a new link.</p>}
    {authConfig() ? <AuthForm mode="signin" /> : <p role="status" className="notice">Staff access opens once Supabase is configured.</p>}
  </section></main>;
}
