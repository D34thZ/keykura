import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import "@fontsource-variable/anuphan";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { HtmlLang } from "@/components/HtmlLang";
import { SiteFooter } from "@/components/SiteFooter";
import { getDictionary, hasLocale, localeHref } from "@/i18n";

// One 404 page for the whole site. The root layout lives under the dynamic [lang] segment, and Next cannot
// render a segment-level not-found there as HTML (it sends an empty `__next_error__` shell and puts the page
// only in the RSC payload). global-not-found.tsx is the documented answer: full HTML + a real 404 status.
// It takes no params, so src/proxy.ts passes the language along in a request header. Reading a header is runtime
// data, which Cache Components only allows inside <Suspense>; so <html lang> is static "th" and HtmlLang corrects
// it to "en" on hydration (the body, h1 and footer in the HTML are already in the right language).
export const metadata: Metadata = { title: { absolute: "404 | Keykura" } };

async function NotFoundPage() {
  const h = (await headers()).get("x-keykura-lang");
  const lang = h && hasLocale(h) ? h : "th";
  const dict = getDictionary(lang);
  const t = dict.notFound;
  return (
    <>
      <HtmlLang lang={dict.meta.htmlLang} />
      <a className="sr-only" href="#main">{dict.common.skipToMain}</a>
      <SiteHeader lang={lang} t={{ header: dict.header, nav: dict.nav }} />
      <main id="main">
        <section className="section" style={{ minHeight: "60svh" }}>
          <div className="container section-head">
            <span className="eyebrow">{t.eyebrow}</span>
            <h1 style={{ fontSize: "clamp(1.9rem, 1.3rem + 2.4vw, 3.2rem)", marginTop: "0.3em" }}>{t.title}</h1>
            <p>{t.desc}</p>
            <p style={{ marginTop: 24, display: "flex", gap: 12, flexWrap: "wrap" }}>
              <Link href={localeHref(lang, "/games#search")} className="btn btn-primary">{t.search}</Link>
              <Link href={localeHref(lang, "/")} className="btn btn-ghost">{dict.comingSoon.back}</Link>
            </p>
          </div>
        </section>
      </main>
      <SiteFooter lang={lang} />
    </>
  );
}

export default function GlobalNotFound() {
  return (
    <html lang="th">
      <body>
        <Suspense>
          <NotFoundPage />
        </Suspense>
      </body>
    </html>
  );
}
