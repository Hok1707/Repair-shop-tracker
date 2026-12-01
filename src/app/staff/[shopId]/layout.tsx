import { getTranslator } from "@/lib/request-preferences";
import { notFound } from "next/navigation";
import { signOut } from "@/app/auth/actions";
import { StaffNavigation } from "@/components/staff-navigation";
import { authConfig } from "@/lib/env";
import { requireStaff } from "@/lib/staff";

export default async function StaffLayout({ children, params }: {
  children: React.ReactNode; params: Promise<{ shopId: string }>;
}) {
  const { t } = await getTranslator();
  if (!authConfig()) notFound();
  const { shop, role } = await requireStaff((await params).shopId);
  return <div className="shell staff-main">
    <div className="row split"><p className="muted">{shop.name}</p><form action={signOut}><button className="quiet">{t("Sign out")}</button></form></div>
    <StaffNavigation shopId={shop.id} owner={role === "owner"} />
    {children}
  </div>;
}
