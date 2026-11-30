import type { NextRequest } from "next/server";
import { decideCustomerQuote } from "@/lib/customer-api";

export async function POST(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  return decideCustomerQuote(request, (await params).jobId);
}
