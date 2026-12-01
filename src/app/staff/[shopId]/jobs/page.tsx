import { getTranslator } from "@/lib/request-preferences";
import Link from "next/link";
import { decodeCursor, encodeCursor, followUpState, formatDeadline, statusLabels, type RepairStatus } from "@/lib/repair";
import { requireStaff } from "@/lib/staff";

type Job = { id: string; device_make: string; device_model: string; status: RepairStatus; created_at: string; next_update_by: string | null };

const filters = {
  all: "All repairs", received: "Received", in_repair: "In repair", ready: "Ready for pickup",
  due_today: "Due today", overdue: "Overdue", collected: "Collected", returned: "Returned",
} as const;
const followUpFilters = ["due_today", "overdue"] as const;
const statusFilters = ["all", "received", "in_repair", "ready", "collected", "returned"] as const;

export default async function JobsPage({ params, searchParams }: {
  params: Promise<{ shopId: string }>; searchParams: Promise<{ filter?: string; cursor?: string }>;
}) {
  const { t, locale } = await getTranslator();
  const [{ shopId }, query] = await Promise.all([params, searchParams]);
  const { client, shop } = await requireStaff(shopId);
  const filter = typeof query.filter === "string" && Object.hasOwn(filters, query.filter) ? query.filter : "all";
  const cursor = typeof query.cursor === "string" ? decodeCursor(query.cursor) : null;
  const { data, error } = await client.rpc("staff_job_page", { p_shop: shopId, p_filter: filter, p_at: cursor?.at ?? null, p_id: cursor?.id ?? null });
  if (error) throw new Error("Could not load repairs.");
  const jobs = (data as Job[]).slice(0, 50);
  const last = jobs.at(-1);
  const nextAt = filter === "due_today" || filter === "overdue" ? last?.next_update_by : last?.created_at;
  const next = last && nextAt && data.length > 50 ? encodeCursor({ at: nextAt, id: last.id }) : null;
  const now = new Date();
  const root = `/staff/${shopId}/jobs`;
  const href = (selected: string, after?: string) => `${root}?${new URLSearchParams({ filter: selected, ...(after ? { cursor: after } : {}) })}`;
  const title = (job: Job) => <Link className="job-link" href={`${root}/${job.id}`}>{job.device_make} {job.device_model}</Link>;
  const deadline = (job: Job) => job.next_update_by
    ? <span className={followUpState(job.next_update_by, now, shop.time_zone) === "overdue" ? "pill overdue" : "muted"}>
      {followUpState(job.next_update_by, now, shop.time_zone) === "overdue" && (t("Overdue") + " · ")}{formatDeadline(job.next_update_by, shop.time_zone, locale)}
    </span> : <span className="muted">{t("No update scheduled")}</span>;

  return <main className="repair-dashboard">
    <header className="repair-hero">
      <h1>{t("Repairs")}</h1>
      <Link className="primary" href={`${root}/new`}>{t("New repair")}</Link>
    </header>
    <nav className="follow-up-panel" aria-labelledby="follow-up-title">
      <h2 id="follow-up-title">{t("Follow-ups")}</h2>
      <div className="follow-up-links">{followUpFilters.map((key) =>
        <Link key={key} href={href(key)} aria-current={filter === key ? "page" : undefined}>
          <span>{t(filters[key])}</span><span aria-hidden="true">›</span>
        </Link>)}</div>
    </nav>
    <nav className="filter repair-status-filters" aria-label={t("Repair status")}>{statusFilters.map((key) =>
      <Link key={key} href={href(key)} aria-current={filter === key ? "page" : undefined} className="secondary">{t(filters[key])}</Link>)}</nav>
    {jobs.length ? <div className="card repair-results">
      <table className="jobs-desktop">
        <thead><tr><th>{t("Device")}</th><th>{t("Status")}</th><th>{t("Next update")}</th></tr></thead>
        <tbody>{jobs.map((job) => <tr key={job.id}><td>{title(job)}</td><td><span className="pill">{t(statusLabels[job.status])}</span></td><td>{deadline(job)}</td></tr>)}</tbody>
      </table>
      <ul className="jobs-mobile update-list">{jobs.map((job) => <li key={job.id}>
        <div className="row split">{title(job)}<span className="pill">{t(statusLabels[job.status])}</span></div><div>{deadline(job)}</div>
      </li>)}</ul>
    </div> : <section className="card stack">
      <h2>{t(filter === "all" ? "No repairs yet" : filter === "due_today" ? "No follow-ups due today" : filter === "overdue" ? "No overdue follow-ups" : "No matching repairs")}</h2>
      {filter === "all" && <p className="muted">{t("Create a repair to start tracking a device.")}</p>}
      {filter !== "all" && <Link className="quiet" href={href("all")}>{t("View all repairs")}</Link>}
    </section>}
    {(cursor || next) && <nav className="row" aria-label={t("Repair pages")}>
      {cursor && <Link className="secondary" href={href(filter)}>{t("First page")}</Link>}
      {next && <Link className="secondary" href={href(filter, next)}>{t("Next page")}</Link>}
    </nav>}
  </main>;
}
