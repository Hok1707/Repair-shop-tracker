import { getTranslator } from "@/lib/request-preferences";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { requireStaff } from "@/lib/staff";
import { manageTeam } from "../actions";

export default async function TeamPage({ params }: { params: Promise<{ shopId: string }> }) {
  const { t } = await getTranslator();
  const { shopId } = await params;
  const { client, role } = await requireStaff(shopId);
  if (role !== "owner") notFound();
  const { data, error } = await client.rpc("staff_team", { p_shop: shopId });
  if (error) throw new Error("Could not load staff.");
  const action = manageTeam.bind(null, shopId);
  const team = data as { user_id: string; email: string; role: string; active: boolean }[];
  return <main className="stack">
    <h1>{t("Team")}</h1>
    <div className="details-grid">
      <section className="card stack"><h2>{t("Shop access")}</h2>
        <ul className="update-list">{team.map((member) => <li key={member.user_id} className="row split">
          <div className="min-w-0 break-all"><p>{member.email}</p><p className="muted">{t(member.active ? member.role : "Access removed")}</p></div>
          {member.active && member.role === "staff" && <ActionForm action={action} label={t("Remove access")} secondary>
            <input type="hidden" name="operation" value="remove" /><input type="hidden" name="userId" value={member.user_id} />
          </ActionForm>}
        </li>)}</ul>
      </section>
      <section className="card stack"><h2>{t("Invite staff")}</h2>
        <ActionForm action={action} label={t("Add access")}>
          <input type="hidden" name="operation" value="invite" /><label>{t("Staff email")}<input type="email" name="email" required /></label>
        </ActionForm>
      </section>
    </div>
  </main>;
}
