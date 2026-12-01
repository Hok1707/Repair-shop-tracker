import Link from "next/link";
import { signOut } from "@/app/auth/actions";
import { ActionForm } from "@/components/action-form";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { isId } from "@/lib/repair";
import { getTranslator } from "@/lib/request-preferences";
import { setShopSuspension } from "./actions";

type ShopSummary = { id: string; name: string; suspended: boolean; member_count: number; repair_count: number };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  const [{ client }, { t, locale }, { after }] = await Promise.all([requirePlatformAdmin(), getTranslator(), searchParams]);
  const { data, error } = await client.rpc("platform_shop_page", { p_after: isId(after) ? after : null });
  if (error) throw new Error("Could not load platform shops.");
  const shops = (data as ShopSummary[]).slice(0, 50);
  const next = data.length > 50 ? shops.at(-1)?.id : null;
  const number = new Intl.NumberFormat(locale);
  return <main className="shell staff-main repair-dashboard">
    <header className="repair-hero">
      <h1>{t("Platform administration")}</h1>
      <form action={signOut}><button className="quiet">{t("Sign out")}</button></form>
    </header>
    {shops.length ? <ul className="admin-shops">{shops.map((shop) => <li className="card stack" key={shop.id}>
      <div className="row split"><h2 className="break-long">{shop.name}</h2>
        <span className={shop.suspended ? "pill overdue" : "pill"}>{t(shop.suspended ? "Suspended" : "Active")}</span></div>
      <dl className="preview-facts">
        <div><dt>{t("Members")}</dt><dd>{number.format(shop.member_count)}</dd></div>
        <div><dt>{t("Repairs")}</dt><dd>{number.format(shop.repair_count)}</dd></div>
      </dl>
      <ActionForm action={setShopSuspension} label={t(shop.suspended ? "Reactivate shop" : "Suspend shop")} secondary>
        <input type="hidden" name="shop" value={shop.id} />
        <input type="hidden" name="operation" value={shop.suspended ? "reactivate" : "suspend"} />
        <label className="admin-confirm"><input type="checkbox" name="confirm" value="yes" required />{t("Confirm this change")}</label>
      </ActionForm>
    </li>)}</ul> : <p className="card">{t("No shops found")}</p>}
    {(after || next) && <nav className="row" aria-label={t("Shop pages")}>
      {after && <Link className="secondary" href="/admin">{t("First page")}</Link>}
      {next && <Link className="secondary" href={`/admin?after=${next}`}>{t("Next page")}</Link>}
    </nav>}
  </main>;
}
