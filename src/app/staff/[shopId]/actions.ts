"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { appOrigin } from "@/lib/env";
import { digestToken, newToken } from "@/lib/customer-security";
import { isId, parseMinorAmount, shopLocalInstant, statusLabels } from "@/lib/repair";
import { requireStaff } from "@/lib/staff";
import { serviceClient } from "@/lib/supabase";

export type FormResult = { error?: string; message?: string; link?: string };
const value = (form: FormData, key: string) => String(form.get(key) ?? "").trim();

export async function createRepair(shopId: string, _: FormResult, form: FormData): Promise<FormResult> {
  const { client } = await requireStaff(shopId);
  const { data, error } = await client.rpc("create_job", {
    p_shop: shopId, p_name: value(form, "customerName"), p_contact: value(form, "contact"),
    p_make: value(form, "make"), p_model: value(form, "model"), p_issue: value(form, "issue"),
  });
  if (error || !isId(data)) return { error: "Could not create the repair. Check the intake fields." };
  redirect(`/staff/${shopId}/jobs/${data}`);
}

export async function updateRepair(shopId: string, jobId: string, _: FormResult, form: FormData): Promise<FormResult> {
  if (!isId(jobId)) return { error: "Repair unavailable." };
  const { client, role, shop } = await requireStaff(shopId);
  const operation = value(form, "operation");
  const ids = { p_shop: shopId, p_job: jobId };
  let response: { error: { code: string; message: string } | null };
  let link: string | undefined;
  let message: string;

  switch (operation) {
    case "issue-link":
    case "revoke-link": {
      const token = operation === "issue-link" ? newToken() : null;
      response = await client.rpc("change_customer_link", { ...ids, p_digest: token ? digestToken(token) : null });
      if (token) link = `${appOrigin()}/track/${jobId}#${token}`;
      message = token ? "New tracking link created." : "Tracking link revoked.";
      break;
    }
    case "deadline":
    case "publish": {
      const input = value(form, "deadline");
      const deadline = input ? shopLocalInstant(input, shop.time_zone) : null;
      if (input && !deadline) return { error: "Choose a valid date and time in the shop’s time zone." };
      const update = operation === "publish" ? value(form, "message") : null;
      if (operation === "publish" && !update) return { error: "Enter a customer update." };
      response = await client.rpc("change_next_update", { ...ids, p_due: deadline, p_message: update });
      message = operation === "publish" ? "Update published." : deadline ? "Update deadline saved." : "Update deadline cleared.";
      break;
    }
    case "quote": {
      const currency = value(form, "currency");
      if (currency !== "USD" && currency !== "KHR") return { error: "Choose a currency." };
      const amount = parseMinorAmount(value(form, "amount"), currency);
      const scope = value(form, "scope");
      if (amount === null || !scope || scope.length > 1000) return { error: "Enter the scope and a valid total." };
      response = await client.rpc("issue_quote", { ...ids, p_scope: scope, p_amount: amount, p_currency: currency });
      message = "Quote issued. The customer can respond using the tracking link.";
      break;
    }
    case "status": {
      const status = value(form, "status");
      if (!Object.hasOwn(statusLabels, status)) return { error: "Choose a repair status." };
      response = await client.rpc("change_repair_status", { ...ids, p_status: status });
      message = "Repair status updated.";
      break;
    }
    case "delete-contact":
      if (role !== "owner") return { error: "Only the shop owner can remove contact details." };
      response = await client.rpc("delete_customer_contact", ids);
      message = "Customer contact details removed.";
      break;
    default:
      return { error: "This action is unavailable." };
  }
  if (response.error) {
    if (response.error.code === "P4290") return { error: "Too many requests. Try again in a moment." };
    return { error: response.error.code === "22023" ? response.error.message : "Could not save the change. Refresh the repair and try again." };
  }
  revalidatePath(`/staff/${shopId}/jobs`);
  revalidatePath(`/staff/${shopId}/jobs/${jobId}`);
  return { message, link };
}

export async function manageTeam(shopId: string, _: FormResult, form: FormData): Promise<FormResult> {
  const { client, role } = await requireStaff(shopId);
  if (role !== "owner") return { error: "Only the shop owner can manage staff." };
  const operation = value(form, "operation");
  let userId = value(form, "userId");
  if (operation === "invite") {
    const email = value(form, "email").toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
    const service = serviceClient();
    const lookup = await service.rpc("find_staff_account", { p_email: email });
    if (lookup.error) return { error: "Could not start the invitation." };
    if (lookup.data?.confirmed && isId(lookup.data.id)) {
      userId = lookup.data.id;
    } else {
      const invite = await service.auth.admin.inviteUserByEmail(email, { redirectTo: `${appOrigin()}/auth/confirm` });
      if (invite.error || !invite.data.user) return { error: "Could not send the invitation. Try again shortly." };
      userId = invite.data.user.id;
    }
  } else if (operation !== "remove") {
    return { error: "This team action is unavailable." };
  }
  if (!isId(userId)) return { error: "Choose a staff account." };
  const { error } = await client.rpc("set_staff_member", { p_shop: shopId, p_user: userId, p_active: operation === "invite" });
  if (error) return { error: "Could not update shop access." };
  revalidatePath(`/staff/${shopId}/team`);
  return { message: operation === "invite" ? "Staff access added. New accounts receive an invitation email." : "Staff access removed." };
}
