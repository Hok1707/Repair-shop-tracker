"use client";

import { useTranslator } from "@/components/preference-controls";

import { useActionState, useEffect, useState } from "react";
import { acceptInvite } from "@/app/auth/actions";

export function InviteForm() {
  const { t } = useTranslator();
  const [token, setToken] = useState<string | null>(null);
  const [state, accept, pending] = useActionState(acceptInvite, {});
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const hash = window.location.hash.slice(1);
      if (hash) history.replaceState(history.state, "", "/auth/confirm");
      setToken(hash);
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  if (token === null) return <p role="status">{t("Loading invitation…")}</p>;
  if (!token) return <p role="status">{t("Open the link from your invitation email to continue.")}</p>;
  return <form action={accept} className="stack">
    <input type="hidden" name="token" value={token} />
    {state.error && <p className="error" role="alert">{t(state.error)}</p>}
    <button className="primary" disabled={pending}>{t("Accept invitation")}</button>
  </form>;
}
