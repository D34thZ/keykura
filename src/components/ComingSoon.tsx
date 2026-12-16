import Link from "next/link";
import { getDictionary, localeHref, type Locale } from "@/i18n";

export function ComingSoon({ lang, eyebrow, title, desc }: { lang: Locale; eyebrow: string; title: string; desc: string }) {
  return (
    <section className="section" style={{ minHeight: "60svh" }}>
      <div className="container section-head">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
        <p>{desc}</p>
        <p style={{ marginTop: 24 }}>
          <Link href={localeHref(lang, "/")} className="btn btn-ghost">{getDictionary(lang).comingSoon.back}</Link>
        </p>
      </div>
    </section>
  );
}
