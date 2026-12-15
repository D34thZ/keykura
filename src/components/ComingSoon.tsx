import Link from "next/link";

export function ComingSoon({ eyebrow, title, desc }: { eyebrow: string; title: string; desc: string }) {
  return (
    <section className="section" style={{ minHeight: "60svh" }}>
      <div className="container section-head">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{desc}</p>
        <p style={{ marginTop: 24 }}>
          <Link href="/" className="btn btn-ghost">← กลับหน้าแรก</Link>
        </p>
      </div>
    </section>
  );
}
