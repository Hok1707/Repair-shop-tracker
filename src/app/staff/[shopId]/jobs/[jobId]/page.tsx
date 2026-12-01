import { getTranslator } from "@/lib/request-preferences";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { UpdateComposer } from "@/components/update-composer";
import { canTransition, formatDeadline, isId, money, statusLabels, type Quote, type RepairStatus } from "@/lib/repair";
import { requireStaff } from "@/lib/staff";
import { updateRepair } from "../../actions";

type Detail = {
  id: string; customer_name: string | null; contact: string | null; device_make: string; device_model: string;
  reported_issue: string; status: RepairStatus; next_update_by: string | null; closed_at: string | null;
};
type Event = { id: number; event: string; actor_kind: string; details: Record<string, string | number>; created_at: string };

function historyLabel(entry: Event) {
  switch (entry.event) {
    case "status_changed": return statusLabels[entry.details.status as RepairStatus] ?? "Status changed";
    case "link_issued": return "Tracking link issued";
    case "link_revoked": return "Tracking link revoked";
    case "quote_issued": return `Quote version ${entry.details.version} issued`;
    case "quote_decided": return `Quote ${entry.details.decision} by link holder`;
    case "customer_update": return "Customer update published";
    case "commitment_set": return "Update deadline scheduled";
    case "commitment_resolved": return `Update commitment ${entry.details.outcome === "on_time" ? "met on time" : entry.details.outcome}`;
    case "contact_removed": return "Contact details removed";
    default: return "Repair updated";
  }
}

export default async function JobPage({ params, searchParams }: {
  params: Promise<{ shopId: string; jobId: string }>; searchParams: Promise<{ before?: string }>;
}) {
  const { t, locale } = await getTranslator();
  const [{ shopId, jobId }, query] = await Promise.all([params, searchParams]);
  if (!isId(jobId)) notFound();
  const { client, role, shop } = await requireStaff(shopId);
  const jobResult = await client.from("jobs").select("id,customer_name,contact,device_make,device_model,reported_issue,status,next_update_by,closed_at")
    .eq("id", jobId).eq("shop_id", shopId).maybeSingle();
  if (jobResult.error) throw new Error("Could not load the repair.");
  if (!jobResult.data) notFound();
  const job = jobResult.data as Detail;
  const before = typeof query.before === "string" && /^[1-9]\d{0,17}$/.test(query.before) ? query.before : null;
  let historyQuery = client.from("job_history").select("id,event,actor_kind,details,created_at").eq("shop_id", shopId).eq("job_id", jobId);
  if (before) historyQuery = historyQuery.lt("id", before);
  const [historyResult, quoteResult] = await Promise.all([
    historyQuery.order("id", { ascending: false }).limit(51),
    client.from("quotes").select("version,scope,amount_minor,currency,decision").eq("shop_id", shopId).eq("job_id", jobId)
      .order("version", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (historyResult.error || quoteResult.error) throw new Error("Could not load repair history.");
  const history = (historyResult.data as Event[]).slice(0, 50);
  const quote = quoteResult.data as Quote | null;
  const action = updateRepair.bind(null, shopId, jobId);
  const root = `/staff/${shopId}/jobs`;
  const path = `${root}/${jobId}`;
  const statusChoices = Object.entries(statusLabels).filter(([next]) => canTransition(job.status, next as RepairStatus, quote?.decision === "approved"));

  return <main className="repair-dashboard">
    <Link href={root} className="job-link">{t("Back to repairs")}</Link>
    <header className="repair-hero"><h1 className="break-long">{job.device_make} {job.device_model}</h1><span className="pill">{t(statusLabels[job.status])}</span></header>
    <div className="details-grid">
      <div className="stack">
        <section className="card stack"><h2>{t("Repair details")}</h2>
          <div><h3>{t("Reported issue · staff only")}</h3><p className="break-long">{job.reported_issue}</p></div>
          {job.customer_name && <div><h3>{t("Customer contact · staff only")}</h3><p className="break-long">{job.customer_name}<br />{job.contact}</p></div>}
          {statusChoices.length > 0 && <ActionForm action={action} label={t("Update status")}>
            <input type="hidden" name="operation" value="status" />
            <label>{t("Next status")}<select name="status">{statusChoices.map(([key, label]) => <option key={key} value={key}>{t(label)}</option>)}</select></label>
          </ActionForm>}
          {!job.closed_at && quote?.decision !== "approved" && job.status !== "ready" && <p className="muted">{t("The current quote needs approval before work can proceed.")}</p>}
          {role === "owner" && job.closed_at && job.customer_name && <ActionForm action={action} label={t("Remove contact details")} secondary>
            <input type="hidden" name="operation" value="delete-contact" />
            <p className="muted">{t("Contact details can be removed")} {new Intl.NumberFormat(locale).format(shop.retention_days)} {t("days after closure.")}</p>
          </ActionForm>}
        </section>
        <section className="card stack"><h2>{t("Repair quote")}</h2>
          {quote && <div><span className="pill">{t("Version")} {quote.version} · {t(quote.decision ?? "Awaiting approval")}</span>
            <p className="quote-amount">{money(quote.amount_minor, quote.currency, locale)}</p><p className="break-long">{quote.scope}</p></div>}
          {!job.closed_at && job.status !== "ready" && <ActionForm action={action} label={quote ? "Issue revised quote" : "Issue quote"}>
            <input type="hidden" name="operation" value="quote" />
            <label>{t("Scope of work")}<textarea name="scope" required maxLength={1000} defaultValue={quote?.scope} /></label>
            <label>{t("Currency")}<select name="currency" defaultValue={quote?.currency ?? "USD"}><option value="USD">USD</option><option value="KHR">KHR</option></select></label>
            <label>{t("Total")}<input name="amount" inputMode="decimal" required maxLength={18} /></label>
          </ActionForm>}
          {!quote && job.closed_at && <p className="muted">{t("No quote was issued.")}</p>}
        </section>
        <section className="card stack" id="history"><h2>{t("Job history")}</h2>
          <ul className="update-list">{history.map((entry) => <li key={entry.id}>
            <div className="row split"><strong>{t(historyLabel(entry))}</strong><time dateTime={entry.created_at} className="muted">{formatDeadline(entry.created_at, shop.time_zone, locale)}</time></div>
            {entry.details.message && <p className="break-long">{entry.details.message}</p>}
          </li>)}</ul>
          {(before || historyResult.data.length > 50) && <nav aria-label={t("History pages")} className="row">
            {before && <Link className="secondary" href={path + "#history"}>{t("Latest history")}</Link>}
            {historyResult.data.length > 50 && <Link className="secondary" href={`${path}?before=${history.at(-1)!.id}#history`}>{t("Older history")}</Link>}
          </nav>}
        </section>
      </div>
      <div className="stack">
        <section className="card stack"><h2>{t("Customer tracking link")}</h2>
          <p className="muted">{t("Share with the customer. Generating a new link replaces the current one.")}</p>
          <ActionForm action={action} label={t("Generate tracking link")} buttons={{ primary: "issue-link", secondary: { label: "Revoke link", value: "revoke-link" } }} />
        </section>
        {!job.closed_at && <>
          <section className="card stack"><h2>{t("Next update by")}</h2>
            <p className="muted">{job.next_update_by ? formatDeadline(job.next_update_by, shop.time_zone, locale) : t("No update scheduled")}</p>
            <ActionForm action={action} label={t("Save deadline")}>
              <input type="hidden" name="operation" value="deadline" />
              <label>{t("Deadline")} ({shop.time_zone})<input type="datetime-local" name="deadline" required /></label>
            </ActionForm>
            {job.next_update_by && <ActionForm action={action} label={t("Clear deadline")} secondary><input type="hidden" name="operation" value="deadline" /></ActionForm>}
          </section>
          <section className="card stack"><h2>{t("Customer update")}</h2>
            <UpdateComposer action={action} endpoint={path + "/draft-update"} timeZone={shop.time_zone}
              drafting={Boolean(process.env.OPENAI_API_KEY && process.env.OPENAI_MODEL)} />
          </section>
        </>}
      </div>
    </div>
  </main>;
}
