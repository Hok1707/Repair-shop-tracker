import { readFile, readdir } from "node:fs/promises";
import { PGlite, type Transaction } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const db = new PGlite();
const shop = "10000000-0000-4000-8000-000000000001";
const otherShop = "10000000-0000-4000-8000-000000000002";
const owner = "20000000-0000-4000-8000-000000000001";
const outsider = "20000000-0000-4000-8000-000000000002";
const employee = "20000000-0000-4000-8000-000000000003";
const link = "a".repeat(64);
const replacement = "b".repeat(64);

async function as<T>(role: "anon" | "authenticated" | "service_role", actor: string, operation: (tx: Transaction) => Promise<T>, aal = "aal2") {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${role}`);
    await tx.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ aal, sub: actor })]);
    return operation(tx);
  });
}

async function createJob() {
  const result = await as("authenticated", owner, (tx) => tx.query<{ id: string }>(
    "select public.create_job($1,'Synthetic Customer','customer@example.test','Sample','Phone','Screen issue') as id", [shop]));
  return result.rows[0].id;
}

async function issue(job: string, digest = link) {
  await as("authenticated", owner, (tx) => tx.query("select public.change_customer_link($1,$2,$3)", [shop, job, digest]));
}

async function details(job: string, digest = link) {
  const result = await as("service_role", "", (tx) => tx.query<{ job: Record<string, unknown> | null }>(
    "select public.customer_job($1,$2) as job", [job, digest]));
  return result.rows[0].job;
}

async function decide(job: string, version: number, decision: string, digest = link) {
  const result = await as("service_role", "", (tx) => tx.query<{ outcome: string }>(
    "select public.customer_decide($1,$2,$3,$4) as outcome", [job, digest, version, decision]));
  return result.rows[0].outcome;
}

beforeAll(async () => {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key,email text,is_sso_user boolean not null default false,email_confirmed_at timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt()->>'sub','')::uuid
    $$;
    grant usage on schema auth to anon, authenticated, service_role;
  `);
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const file of (await readdir(migrations)).filter((name) => name.endsWith(".sql")).sort()) {
    await db.exec(await readFile(new URL(file, migrations), "utf8"));
  }
  await db.query("insert into auth.users (id,email) values ($1,'owner@example.test'),($2,'outside@example.test'),($3,'staff@example.test')", [owner, outsider, employee]);
  await db.query("insert into public.shops (id,name) values ($1,'First Shop'),($2,'Second Shop')", [shop, otherShop]);
  await db.query("insert into public.shop_memberships (shop_id,user_id,role) values ($1,$2,'owner'),($3,$4,'owner'),($1,$5,'staff')", [shop, owner, otherShop, outsider, employee]);
}, 30_000);

afterAll(async () => { await db.close(); });

describe("Supabase Postgres migrations", () => {
  it("paginates stable lists without mixing shops", async () => {
    await db.query(`
      insert into public.jobs (shop_id,device_make,device_model,reported_issue,created_at)
      select $1,'Sample','Page','Synthetic','2030-01-01T00:00:00Z'::timestamptz from generate_series(1,53)
    `, [shop]);
    await db.query(`
      insert into public.jobs (shop_id,device_make,device_model,reported_issue,created_at)
      values ($1,'Other Shop','Phone','Synthetic','2030-01-01T00:00:00Z')
    `, [otherShop]);
    const first = await as("authenticated", owner, (tx) => tx.query<{ id: string; created_at: Date; device_make: string }>(
      "select * from public.staff_job_page($1,'all',null,null)", [shop]));
    expect(first.rows).toHaveLength(51);
    const visible = first.rows.slice(0, 50);
    const cursor = visible.at(-1)!;
    const second = await as("authenticated", owner, (tx) => tx.query<{ id: string; device_make: string }>(
      "select * from public.staff_job_page($1,'all',$2,$3)", [shop, cursor.created_at, cursor.id]));
    expect(second.rows).toHaveLength(3);
    expect(second.rows.every((job) => job.device_make === "Sample")).toBe(true);
    expect(second.rows.some((job) => visible.some((item) => item.id === job.id))).toBe(false);
  });

  it("scopes repair access to active MFA shop memberships", async () => {
    const job = await createJob();
    const rows = () => (tx: Transaction) => tx.query("select id from public.jobs where id = $1", [job]);
    expect((await as("authenticated", owner, rows())).rows).toEqual([{ id: job }]);
    expect((await as("authenticated", outsider, rows())).rows).toEqual([]);
    expect((await as("authenticated", owner, rows(), "aal1")).rows).toEqual([]);
    await expect(as("anon", "", rows())).rejects.toMatchObject({ code: "42501" });
    await expect(as("authenticated", owner, (tx) => tx.query("update public.jobs set status='ready' where id=$1", [job])))
      .rejects.toMatchObject({ code: "42501" });
    expect((await as("authenticated", employee, rows())).rows).toEqual([{ id: job }]);
    await as("authenticated", owner, (tx) => tx.query("select public.set_staff_member($1,$2,false)", [shop, employee]));
    expect((await as("authenticated", employee, rows())).rows).toEqual([]);
  });

  it("revokes access on replacement and projects only customer fields", async () => {
    const job = await createJob();
    await issue(job);
    expect(await details(job)).toEqual({ status: "received", updates: [], quote: null, timeZone: "Asia/Phnom_Penh", nextUpdateBy: null });
    await issue(job, replacement);
    expect(await details(job)).toBeNull();
    expect(await details(job, replacement)).toMatchObject({ status: "received" });
    await db.query("update public.customer_links set expires_at = now() - interval '1 minute' where job_id=$1", [job]);
    expect(await details(job, replacement)).toBeNull();
    await as("authenticated", owner, (tx) => tx.query("select public.change_customer_link($1,$2,null)", [shop, job]));
  });

  it("rejects superseded quotes and records an idempotent decision before permitting repair", async () => {
    const job = await createJob();
    await issue(job);
    const pending = () => as("authenticated", owner, (tx) => tx.query("select public.change_repair_status($1,$2,'in_repair')", [shop, job]));
    await expect(pending()).rejects.toMatchObject({ code: "22023" });
    for (const amount of [5500, 6000]) {
      await as("authenticated", owner, (tx) => tx.query("select public.issue_quote($1,$2,'Screen replacement',$3,'USD')", [shop, job, amount]));
    }
    expect(await decide(job, 1, "approved")).toBe("conflict");
    expect(await decide(job, 2, "approved")).toBe("recorded");
    expect(await decide(job, 2, "approved")).toBe("already_recorded");
    expect(await decide(job, 2, "declined")).toBe("conflict");
    await pending();
    const audit = await db.query("select actor_kind,details from public.job_history where job_id=$1 and event='quote_decided'", [job]);
    expect(audit.rows).toEqual([{ actor_kind: "link_holder", details: { decision: "approved", version: 2 } }]);
    await as("authenticated", owner, (tx) => tx.query("select public.change_customer_link($1,$2,null)", [shop, job]));
  });

  it("preserves missed commitments and clears the current deadline when closing", async () => {
    const job = await createJob();
    await issue(job);
    await as("authenticated", owner, (tx) => tx.query("select public.change_next_update($1,$2,now()+interval '10 minutes',null)", [shop, job]));
    expect(await details(job)).toMatchObject({ nextUpdateBy: expect.any(String) });
    await db.query("update public.jobs set next_update_by = now() - interval '1 minute' where id=$1", [job]);
    const queue = await as("authenticated", owner, (tx) => tx.query("select id from public.staff_job_page($1,'overdue',null,null)", [shop]));
    expect(queue.rows).toContainEqual({ id: job });
    await as("authenticated", owner, (tx) => tx.query("select public.change_next_update($1,$2,now()+interval '10 minutes','Parts arrived.')", [shop, job]));
    const outcomes = await db.query("select details->>'outcome' as outcome from public.job_history where job_id=$1 and event='commitment_resolved' order by id", [job]);
    expect(outcomes.rows).toEqual([{ outcome: "missed" }]);
    await as("authenticated", owner, (tx) => tx.query("select public.change_repair_status($1,$2,'returned')", [shop, job]));
    expect(await details(job)).toMatchObject({ nextUpdateBy: null, updates: [expect.objectContaining({ message: "Parts arrived." })] });
    await expect(as("authenticated", owner, (tx) => tx.query("select public.delete_customer_contact($1,$2)", [shop, job]))).rejects.toMatchObject({ code: "22023" });
    await db.query("update public.jobs set closed_at = now() - interval '200 days' where id=$1", [job]);
    await as("authenticated", owner, (tx) => tx.query("select public.delete_customer_contact($1,$2)", [shop, job]));
    expect((await db.query("select customer_name,contact from public.jobs where id=$1", [job])).rows).toEqual([{ customer_name: null, contact: null }]);
  });
});

describe("platform administration", () => {
  it("keeps aggregate access separate and suspends existing customer sessions", async () => {
    const job = await createJob();
    const digest = "c".repeat(64);
    await issue(job, digest);
    await db.query("insert into app_private.platform_admins(user_id) values ($1)", [outsider]);
    const directory = (tx: Transaction) => tx.query<Record<string, unknown>>("select * from public.platform_shop_page()");
    await expect(as("authenticated", owner, directory)).rejects.toMatchObject({ code: "42501" });
    await expect(as("authenticated", outsider, directory, "aal1")).rejects.toMatchObject({ code: "42501" });
    const visible = await as("authenticated", outsider, directory);
    expect(visible.rows).toHaveLength(2);
    expect(Object.keys(visible.rows[0]).sort()).toEqual(["id", "member_count", "name", "repair_count", "suspended"]);
    expect((await as("authenticated", outsider, (tx) => tx.query("select * from public.jobs"))).rows).toEqual([]);
    expect((await as("authenticated", outsider, (tx) => tx.query("select * from public.shop_memberships"))).rows).toEqual([]);
    const suspend = (state: boolean) => as("authenticated", outsider, (tx) =>
      tx.query("select public.set_shop_suspension($1,$2)", [shop, state]));
    try {
      await suspend(true);
      expect(await details(job, digest)).toBeNull();
      expect(await decide(job, 1, "approved", digest)).toBe("invalid_link");
      await expect(createJob()).rejects.toMatchObject({ code: "42501" });
      await suspend(false);
      expect(await details(job, digest)).toMatchObject({ status: "received" });
      const events = await db.query("select action from app_private.platform_audit where shop_id=$1 and actor_id=$2 order by id", [shop, outsider]);
      expect(events.rows).toEqual([{ action: "suspended" }, { action: "reactivated" }]);
    } finally {
      await suspend(false);
      await db.query("delete from app_private.platform_admins where user_id=$1", [outsider]);
      await db.query("delete from public.customer_links where job_id=$1", [job]);
    }
  });

  it("limits direct link issuance without blocking revocation", async () => {
    const job = await createJob();
    const bucket = `issue-link:staff:${owner}`;
    await db.query("delete from app_private.rate_windows where bucket=$1", [bucket]);
    try {
      for (let i = 0; i < 10; i++) await issue(job, "d".repeat(64));
      await expect(issue(job, "d".repeat(64))).rejects.toMatchObject({ code: "P4290" });
      await as("authenticated", owner, (tx) => tx.query("select public.change_customer_link($1,$2,null)", [shop, job]));
      expect(await details(job, "d".repeat(64))).toBeNull();
    } finally { await db.query("delete from app_private.rate_windows where bucket=$1", [bucket]); }
  });
});
