import "server-only";
import { cookies } from "next/headers";
import { customerCsrf, secureEqual } from "./customer-security";

export const setupCookie = "repair_staff_setup";

function secret() {
  const key = process.env.CUSTOMER_SESSION_SECRET;
  if (!key || key.length < 32) throw new Error("The staff setup secret is unavailable.");
  return key;
}

export function createSetupTicket(userId: string) {
  const expiry = String(Date.now() + 600_000);
  return `${expiry}.${customerCsrf("staff-setup", userId + "." + expiry, secret())}`;
}

export async function hasSetupTicket(userId: string) {
  const value = (await cookies()).get(setupCookie)?.value;
  if (!value || !/^\d{13}\.[A-Za-z0-9_-]{43}$/.test(value)) return false;
  const [expiry, signature] = value.split(".");
  return Number(expiry) >= Date.now() && secureEqual(signature, customerCsrf("staff-setup", userId + "." + expiry, secret()));
}
