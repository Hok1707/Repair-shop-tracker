import { exchangeCustomerLink } from "@/lib/customer-api";

export async function POST(request: Request, { params }: { params: Promise<{ jobId: string }> }) {
  return exchangeCustomerLink(request, (await params).jobId);
}
