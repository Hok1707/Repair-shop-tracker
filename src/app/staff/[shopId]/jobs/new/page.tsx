import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { createRepair } from "../../actions";

export default async function NewRepairPage({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  return <main className="stack" style={{ maxWidth: 600 }}>
    <Link className="job-link" href={`/staff/${shopId}/jobs`}>Back to repairs</Link>
    <h1>New repair</h1>
    <section className="card">
      <ActionForm action={createRepair.bind(null, shopId)} label="Create repair">
        <label>Customer name<input name="customerName" required maxLength={100} /></label>
        <label>Phone or email<input name="contact" required maxLength={150} /></label>
        <label>Device make<input name="make" required maxLength={80} /></label>
        <label>Device model<input name="model" required maxLength={80} /></label>
        <label>Reported issue · staff only<textarea name="issue" required maxLength={1000} /></label>
      </ActionForm>
    </section>
  </main>;
}
