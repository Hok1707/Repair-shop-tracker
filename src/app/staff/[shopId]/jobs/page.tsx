import Link from "next/link";
import { decodeCursor, encodeCursor, followUpState, formatDeadline, statusLabels, type RepairStatus } from "@/lib/repair";
import { requireStaff } from "@/lib/staff";

type Job = { id: string; device_make: string; device_model: string; status: RepairStatus; created_at: string; next_update_by: string | null };

const filters = {
  all: "All repairs", received: "Received", in_repair: "In repair", ready: "Ready for pickup",
  due_today: "Due today", overdue: "Overdue", collected: "Collected", returned: "Returned",
} as const;

export default async function JobsPage({ params, searchParams }: {
  params: Promise<{ shopId: string }>; searchParams: Promise<{ filter?: string; cursor?: string }>;
}) {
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
      {followUpState(job.next_update_by, now, shop.time_zone) === "overdue" && "Overdue · "}{formatDeadline(job.next_update_by, shop.time_zone)}
    </span> : <span className="muted">No update scheduled</span>;

  return <main className="stack">
    <div className="row split"><h1>Repairs</h1><Link className="primary" href={`${root}/new`}>New repair</Link></div>
    <nav className="filter" aria-label="Repair filters">{Object.entries(filters).map(([key, label]) =>
      <Link key={key} href={href(key)} aria-current={filter === key ? "page" : undefined} className="secondary">{label}</Link>)}</nav>
    {jobs.length ? <div className="card">
      <table className="jobs-desktop">
        <thead><tr><th>Device</th><th>Status</th><th>Next update</th></tr></thead>
        <tbody>{jobs.map((job) => <tr key={job.id}><td>{title(job)}</td><td><span className="pill">{statusLabels[job.status]}</span></td><td>{deadline(job)}</td></tr>)}</tbody>
      </table>
      <ul className="jobs-mobile update-list">{jobs.map((job) => <li key={job.id}>
        <div className="row split">{title(job)}<span className="pill">{statusLabels[job.status]}</span></div><div>{deadline(job)}</div>
      </li>)}</ul>
    </div> : <section className="card"><p>{filter === "all" ? "No repairs yet. Create a repair to get started." : "No repairs match this filter."}</p></section>}
    {(cursor || next) && <nav className="row" aria-label="Repair pages">
      {cursor && <Link className="secondary" href={href(filter)}>First page</Link>}
      {next && <Link className="secondary" href={href(filter, next)}>Next page</Link>}
    </nav>}
  </main>;
}
