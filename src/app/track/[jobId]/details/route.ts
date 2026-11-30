import type { NextRequest } from "next/server";
import { customerDetails } from "@/lib/customer-api";

export async function GET(request: NextRequest, { params }: { params: Promise<{ jobId: string }> }) {
  return customerDetails(request, (await params).jobId);
}
