"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { formatDeadline, money, statusLabels, type CustomerJob, type RepairStatus } from "@/lib/repair";

const heading: Record<RepairStatus, string> = {
  received: "Your device has arrived.", in_repair: "Your repair is underway.",
  ready: "Ready for pickup.", collected: "Your device has been collected.", returned: "Returned unrepaired.",
};
const stages: RepairStatus[] = ["received", "in_repair", "ready", "collected"];
type TrackingResult = { job: CustomerJob; csrf: string };
type Decision = "approved" | "declined";

export function TrackingView({ jobId }: { jobId: string }) {
  const [result, setResult] = useState<TrackingResult | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  const reduced = useReducedMotion();
  const base = `/track/${jobId}`;

  useEffect(() => {
    const controller = new AbortController();
    async function open() {
      try {
        const token = window.location.hash.slice(1);
        if (token) {
          const exchange = await fetch(base + "/exchange", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }), signal: controller.signal,
          });
          if (!exchange.ok) {
            const payload = await exchange.json();
            if (exchange.status === 404) history.replaceState(history.state, "", base);
            setError(payload.error);
            return;
          }
          history.replaceState(history.state, "", base);
        }
        const response = await fetch(base + "/details", { signal: controller.signal, cache: "no-store" });
        const payload = await response.json();
        if (response.ok) setResult(payload);
        else setError(payload.error);
      } catch {
        if (!controller.signal.aborted) setError("Could not load the repair. Try again shortly.");
      }
    }
    void open();
    return () => controller.abort();
  }, [base]);

  async function decide(decision: Decision) {
    if (!result?.job.quote || pending) return;
    const version = result.job.quote.version;
    setPending(true);
    setFeedback("");
    try {
      const response = await fetch(base + "/quote", { method: "POST",
        headers: { "Content-Type": "application/json", "x-csrf-token": result.csrf },
        body: JSON.stringify({ version, decision }),
      });
      const payload = await response.json();
      if (response.ok) {
        setResult({ ...result, job: { ...result.job, quote: { ...result.job.quote, decision } } });
        setFeedback(decision === "approved" ? "Quote approved." : "Quote declined.");
      } else if (response.status === 404) {
        setError(payload.error);
        setResult(null);
      } else {
        setFeedback(payload.error);
        if (response.status === 409) {
          const updated = await fetch(base + "/details", { cache: "no-store" });
          if (updated.ok) setResult(await updated.json());
          else if (updated.status === 404) {
            setError("This repair link is unavailable.");
            setResult(null);
          }
        }
      }
    } catch { setFeedback("Could not confirm the decision. Please try again."); }
    finally { setPending(false); }
  }

  if (error) return <section className="card stack"><h1>{error}</h1>
    {error === "This repair link is unavailable." && <p>Contact the shop for a new link.</p>}
  </section>;
  if (!result) return <p role="status" className="muted">Loading repair status…</p>;
  const { job } = result;
  const step = stages.indexOf(job.status);
  const closed = job.status === "collected" || job.status === "returned";
  const title = job.status === "in_repair" && job.quote?.decision !== "approved"
    ? job.quote?.decision === "declined" ? "Work is paused." : "Waiting for quote approval."
    : heading[job.status];
  return <>
    <header className="tracking-lead">
      <h1>{title}</h1>
      {job.nextUpdateBy && <p className="muted">Next update by <strong>{formatDeadline(job.nextUpdateBy, job.timeZone)}</strong></p>}
    </header>
    <div className="details-grid">
      <section className="card stack" aria-label="Repair progress">
        <h2>Repair progress</h2>
        <ol className="timeline">
          {(job.status === "returned" ? ["returned" as const] : stages).map((stage, index) => <li key={stage}
            aria-current={stage === job.status ? "step" : undefined}
            data-done={stage === job.status || (step >= 0 && index < step)}>
            <motion.span aria-hidden="true" className="timeline-dot"
              initial={reduced || stage !== job.status ? false : { scale: .78 }}
              animate={{ scale: 1 }} transition={{ duration: reduced ? 0 : .18 }} />
            <span>{statusLabels[stage]}</span>
          </li>)}
        </ol>
      </section>
      <div className={job.quote && !job.quote.decision && !closed ? "stack tracking-quote" : "stack"}>
        {job.quote && <section className="card stack"><h2>Repair quote</h2>
          <p className="quote-amount">{money(job.quote.amount_minor, job.quote.currency)}</p>
          <p className="break-long">{job.quote.scope}</p>
          {job.quote.decision ? <p><span className="pill">{job.quote.decision === "approved" ? "Approved" : "Declined"}</span></p>
            : !closed && <div className="quote-actions">
              <button type="button" className="primary" disabled={pending} onClick={() => decide("approved")}>Approve quote</button>
              <button type="button" className="secondary" disabled={pending} onClick={() => decide("declined")}>Decline</button>
            </div>}
          <div role="status" aria-live="polite">{feedback && <motion.p initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : .16 }}>{feedback}</motion.p>}</div>
        </section>}
        {job.updates.length > 0 && <section className="card stack"><h2>Shop updates</h2>
          <ul className="update-list">{job.updates.map((update, index) => <li key={`${update.at}-${index}`}>
            <p className="break-long">{update.message}</p><time dateTime={update.at} className="muted">{formatDeadline(update.at, job.timeZone)}</time>
          </li>)}</ul>
        </section>}
      </div>
    </div>
  </>;
}
