"use client";

import { ShareRepairMessage } from "./share-repair-message";
import { useTranslator } from "@/components/preference-controls";

import { useActionState, useState, type ReactNode } from "react";
import type { FormResult } from "@/app/staff/[shopId]/actions";

export function ActionForm({ action, children, label, secondary = false, buttons }: {
  action: (state: FormResult, data: FormData) => Promise<FormResult>;
  children?: ReactNode;
  label: string;
  secondary?: boolean;
  buttons?: { primary: string; secondary: { label: string; value: string } };
}) {
  const { t } = useTranslator();
  const [state, submit, pending] = useActionState(action, {});
  const [copied, setCopied] = useState("");
  return <form action={submit} className="stack">
    {children}
    <div className="row">
      <button className={secondary ? "secondary" : "primary"} name={buttons ? "operation" : undefined} value={buttons?.primary} disabled={pending}>{pending ? t("Working…") : t(label)}</button>
      {buttons && <button className="secondary" name="operation" value={buttons.secondary.value} disabled={pending}>{t(buttons.secondary.label)}</button>}
    </div>
    {state.error && <p className="error" role="alert">{t(state.error)}</p>}
    {state.message && <p className="muted" role="status">{t(state.message)}</p>}
    {state.link && <div className="stack notice">
      <label>{t("Private tracking link")}<input readOnly value={state.link} onFocus={(event) => event.currentTarget.select()} /></label>
      <button className="secondary" type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(state.link!); setCopied(state.link!); }
        catch { setCopied(""); }
      }}>{t(copied === state.link ? "Copied" : "Copy link")}</button>
      <ShareRepairMessage key={state.link} link={state.link} />
    </div>}
  </form>;
}
