import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { authConfig } from "@/lib/env";
import { staffSession, type Shop } from "@/lib/staff";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  if (!authConfig()) redirect("/sign-in");
  const { client } = await staffSession();
  const result = await client.from("shops").select("id,name").order("name").limit(100);
  if (result.error) throw new Error("Could not load your shops.");
  const shops = result.data as Pick<Shop, "id" | "name">[];
  if (shops.length === 1) redirect(`/staff/${shops[0].id}/jobs`);
  return <main className="auth-shell"><section className="card stack">
    <h1>Your shops</h1>
    {shops.length ? shops.map((shop) => <Link key={shop.id} className="secondary" href={`/staff/${shop.id}/jobs`}>{shop.name}</Link>)
      : <p>You don’t have access to a shop yet. Contact your shop owner.</p>}
    <form action={signOut}><button className="quiet">Sign out</button></form>
  </section></main>;
}
