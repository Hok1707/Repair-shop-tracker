import Link from "next/link";

export default function Home() {
  return <main className="shell landing">
    <div className="hero-copy">
      <h1>Every repair,<br />in view.</h1>
      <p>From intake to pickup. Keep repair jobs moving and give customers one place to check what’s next.</p>
      <Link href="/sign-in" className="primary">Staff sign in</Link>
    </div>
    <section className="hero-preview" aria-label="Example repair status">
      <div className="preview-top"><span>Repair status</span><span className="preview-dot" aria-hidden="true" /></div>
      <h2>Ready for pickup.</h2>
      <div className="preview-track" aria-hidden="true"><span /><span /><span /><span /></div>
      <div className="preview-labels"><span>Received</span><span>Repaired</span><span>Pickup</span></div>
    </section>
  </main>;
}
