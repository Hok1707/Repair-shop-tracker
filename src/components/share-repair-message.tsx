"use client";

import { useState } from "react";
import { useTranslator } from "./preference-controls";
import { buildRepairShareMessage } from "@/lib/share-message";

export function ShareRepairMessage({ link }: { link: string }) {
  const { locale, t } = useTranslator();
  const [copied, setCopied] = useState("");
  const message = buildRepairShareMessage(locale, link);
  return <details className="share-message">
    <summary>{t("WhatsApp message")}</summary>
    <div className="stack">
      <label>{t("WhatsApp message")}<textarea readOnly value={message} /></label>
      <p className="muted">{t("Copy the message, then paste it into the customer’s chat.")}</p>
      <div className="row">
        <button type="button" className="secondary" onClick={async () => {
          try { await navigator.clipboard.writeText(message); setCopied(message); }
          catch { setCopied(""); }
        }}>{t(copied === message ? "Copied" : "Copy WhatsApp message")}</button>
        <a className="quiet" href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer">{t("Open WhatsApp")}</a>
      </div>
    </div>
  </details>;
}
