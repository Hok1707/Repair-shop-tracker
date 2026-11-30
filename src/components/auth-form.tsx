"use client";

import { useActionState } from "react";
import { enrollMfa, setPassword, signIn } from "@/app/auth/actions";

export function AuthForm({ mode, factor }: { mode: "signin" | "setup" | "mfa"; factor?: string }) {
  const action = mode === "signin" ? signIn : mode === "setup" ? setPassword : enrollMfa;
  const [state, submit, pending] = useActionState(action, { factor });
  return (
    <form action={submit} className="stack">
      {mode === "signin" && <label>Email<input name="email" type="email" required autoComplete="username" /></label>}
      {mode !== "mfa" && <label>Password<input name="password" type="password" required autoComplete={mode === "signin" ? "current-password" : "new-password"} minLength={mode === "setup" ? 12 : undefined} /></label>}
      {mode === "mfa" && state.secret && <div className="notice"><p>Add this key to your authenticator app.</p><code className="break-all">{state.secret}</code></div>}
      {mode === "mfa" && state.factor && <>
        <input type="hidden" name="factor" value={state.factor} />
        <label>Authenticator code<input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required /></label>
      </>}
      {state.error && <p role="alert" className="error">{state.error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "setup" ? "Set password" : state.factor ? "Verify code" : "Set up authenticator"}</button>
    </form>
  );
}
