"use client";

import { useTranslator } from "@/components/preference-controls";

import { useRef, useState } from "react";
import { ActionForm } from "./action-form";
import type { FormResult } from "@/app/staff/[shopId]/actions";

export function UpdateComposer({ action, endpoint, timeZone, drafting }: {
  action: (state: FormResult, form: FormData) => Promise<FormResult>;
  endpoint: string; timeZone: string; drafting: boolean;
}) {
  const { t } = useTranslator();
  const [message, setMessage] = useState("");
  const [language, setLanguage] = useState("English");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const revision = useRef(0);
  async function draft() {
    const before = revision.current;
    setPending(true);
    setFeedback("");
    try {
      const response = await fetch(`${endpoint}?${new URLSearchParams({ language })}`, { method: "POST" });
      const payload = await response.json();
      if (!response.ok) { setFeedback(payload.error); return; }
      if (revision.current !== before) return;
      setMessage(payload.text);
      setFeedback("Draft ready. Review it before publishing.");
    } catch { setFeedback("AI drafting is unavailable. You can still write the update yourself."); }
    finally { setPending(false); }
  }

  return <div className="stack">
    {drafting && <div className="stack">
      <label>{t("Draft language")}<select value={language} onChange={(event) => setLanguage(event.target.value)}>
        <option value="English">{t("English")}</option><option value="Khmer">{t("Khmer")}</option>
      </select></label>
      <button className="secondary" type="button" disabled={pending || message.trim().length > 0} onClick={draft}>
        {t(pending ? "Drafting…" : "Draft with AI")}
      </button>
      {feedback && <p role="status" className="muted">{t(feedback)}</p>}
    </div>}
    <ActionForm action={async (state, data) => {
      revision.current++;
      const result = await action(state, data);
      if (!result.error) { setMessage(""); setFeedback(""); }
      return result;
    }} label={t("Publish update")}>
      <input type="hidden" name="operation" value="publish" />
      <label>{t("Message customers can see")}<textarea name="message" required maxLength={1000}
        value={message} onChange={(event) => { revision.current++; setMessage(event.target.value); }} /></label>
      <label>{t("Following update deadline")} ({timeZone}, {t("optional")})<input type="datetime-local" name="deadline" /></label>
    </ActionForm>
  </div>;
}
