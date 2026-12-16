import { lang } from "next/root-params";
import Link from "next/link";
import { getDictionary, hasLocale, localeHref } from "@/i18n";

export default async function NotFound() {
  const current = await lang();
  const l = hasLocale(current) ? current : "th";
  const t = getDictionary(l).notFound;
  return (
    <section className="section" style={{ minHeight: "60svh" }}>
      <div className="container section-head">
        <span className="eyebrow">{t.eyebrow}</span>
        <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.title}</h1>
        <p>{t.desc}</p>
        <p style={{ marginTop: 24, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <Link href={localeHref(l, "/games#search")} className="btn btn-primary">{t.search}</Link>
          <Link href={localeHref(l, "/")} className="btn btn-ghost">{getDictionary(l).comingSoon.back}</Link>
        </p>
      </div>
    </section>
  );
}
