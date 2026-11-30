import { NextResponse } from "next/server";
import { draftCustomerUpdate } from "@/lib/drafts";
import { appOrigin } from "@/lib/env";
import { sameOrigin } from "@/lib/customer-security";
import { isId, statusLabels, type RepairStatus } from "@/lib/repair";
import { requireStaff } from "@/lib/staff";
import { serviceClient } from "@/lib/supabase";

const reply = (data: object, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function POST(request: Request, { params }: { params: Promise<{ shopId: string; jobId: string }> }) {
  const { shopId, jobId } = await params;
  if (!sameOrigin(request.headers.get("origin"), appOrigin()) || !isId(jobId)) return reply({ error: "Drafting is unavailable." }, 403);
  const { client } = await requireStaff(shopId);
  const { data } = await client.from("jobs").select("status,closed_at").eq("shop_id", shopId).eq("id", jobId).maybeSingle();
  if (!data || data.closed_at) return reply({ error: "Drafting is unavailable for this repair." }, 404);
  const language = new URL(request.url).searchParams.get("language");
  if (language !== "English" && language !== "Khmer") return reply({ error: "Choose a supported language." }, 400);
  const key = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL;
  const failed = () => reply({ error: "AI drafting is unavailable. You can still write the update yourself." }, 503);
  if (!key || !model) return failed();
  try {
    const limit = await serviceClient().rpc("consume_rate", { p_bucket: `draft:${shopId}`, p_limit: 5 });
    if (limit.error) return failed();
    if (!limit.data) return reply({ error: "Draft limit reached. Try again shortly or write the update yourself." }, 429);
    const text = await draftCustomerUpdate({ status: statusLabels[data.status as RepairStatus], language }, { key, model });
    return text ? reply({ text }) : failed();
  } catch { return failed(); }
}
