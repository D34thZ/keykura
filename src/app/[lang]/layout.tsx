import type { Metadata, Viewport } from "next";
import "../fonts.css";
import "../globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { RevealObserver } from "@/components/RevealObserver";
import { INDEXABLE, SITE_URL } from "@/lib/site";
import { LOCALES, getDictionary, langOf } from "@/i18n";

export function generateStaticParams() {
  return LOCALES.map((lang) => ({ lang }));
}

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const lang = await langOf(params);
  const t = getDictionary(lang);
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.meta.siteTitle, template: "%s | Keykura" },
    description: t.meta.siteDescription,
    openGraph: { siteName: "Keykura", locale: t.meta.ogLocale, type: "website" },
    twitter: { card: "summary_large_image" },
    manifest: "/manifest.webmanifest",
    // Only the real keykura.com deployment (SITE_ENV=production) may be indexed; previews are noindex.
    ...(INDEXABLE ? {} : { robots: { index: false, follow: false } }),
  };
}

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const lang = await langOf(params);
  const t = getDictionary(lang);
  // The two subsets every page uses; fetched in parallel with the CSS so the web font is there before first paint.
  return (
    <html lang={t.meta.htmlLang}>
      <body>
        {["thai", "latin"].map((subset) => (
          <link key={subset} rel="preload" href={`/fonts/anuphan-${subset}-wght-normal.woff2`} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
        <a className="sr-only" href="#main">{t.common.skipToMain}</a>
        <SiteHeader lang={lang} t={{ header: t.header, nav: t.nav }} />
        <main id="main">{children}</main>
        <SiteFooter lang={lang} />
        <RevealObserver />
      </body>
    </html>
  );
}
