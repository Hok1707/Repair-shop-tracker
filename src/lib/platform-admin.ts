import "server-only";
import { notFound, redirect } from "next/navigation";
import { authConfig } from "./env";
import { staffSession } from "./staff";

export async function requirePlatformAdmin() {
  if (!authConfig()) redirect("/sign-in");
  const session = await staffSession();
  const { data, error } = await session.client.rpc("is_platform_admin");
  if (error || data !== true) notFound();
  return session;
}
