"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { sameOrigin } from "@/lib/customer-security";
import { appOrigin } from "@/lib/env";
import { requirePlatformAdmin } from "@/lib/platform-admin";
import { isId } from "@/lib/repair";
import type { FormResult } from "@/app/staff/[shopId]/actions";

export async function setShopSuspension(_: FormResult, form: FormData): Promise<FormResult> {
  const shop = form.get("shop");
  const operation = form.get("operation");
  if (!sameOrigin((await headers()).get("origin"), appOrigin()) || !isId(shop)
    || (operation !== "suspend" && operation !== "reactivate") || form.get("confirm") !== "yes") {
    return { error: "Confirm this change" };
  }
  const { client } = await requirePlatformAdmin();
  const { error } = await client.rpc("set_shop_suspension", { p_shop: shop, p_suspended: operation === "suspend" });
  if (error?.code === "P4290") return { error: "Too many requests. Try again in a moment." };
  if (error) return { error: "Could not update the shop. Try again shortly." };
  revalidatePath("/admin");
  return { message: "Shop status updated." };
}
