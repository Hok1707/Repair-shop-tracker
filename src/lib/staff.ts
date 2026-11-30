import "server-only";
import { notFound, redirect } from "next/navigation";
import { isId } from "./repair";
import { staffClient } from "./supabase";

export type Shop = { id: string; name: string; time_zone: string; retention_days: number };

export async function staffSession(requireMfa = true) {
  const client = await staffClient();
  const { data, error } = await client.auth.getClaims();
  if (error || !data?.claims.sub) redirect("/sign-in");
  if (requireMfa && data.claims.aal !== "aal2") redirect("/mfa");
  return { client, userId: data.claims.sub };
}

export async function requireStaff(shopId: string) {
  if (!isId(shopId)) notFound();
  const { client, userId } = await staffSession();
  const { data: member, error } = await client.from("shop_memberships")
    .select("role").eq("shop_id", shopId).eq("user_id", userId).eq("active", true).maybeSingle();
  if (error) throw new Error("Could not check shop membership.");
  if (!member) notFound();
  const { data: shop, error: shopError } = await client.from("shops")
    .select("id,name,time_zone,retention_days").eq("id", shopId).single();
  if (shopError) throw new Error("Could not load the shop.");
  return { client, userId, shop: shop as Shop, role: member.role as "owner" | "staff" };
}
