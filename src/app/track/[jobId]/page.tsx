import type { Metadata } from "next";
import { TrackingView } from "@/components/tracking-view";
import { isId } from "@/lib/repair";

export const metadata: Metadata = { title: "Track your repair", robots: { index: false, follow: false } };

export default async function TrackPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  return <main className="shell tracking">
    {isId(jobId) ? <TrackingView jobId={jobId} /> : <section className="card stack">
      <h1>This repair link is unavailable.</h1><p>Contact the shop for a new link.</p>
    </section>}
  </main>;
}
