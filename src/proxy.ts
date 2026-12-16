import { NextResponse, type NextRequest } from "next/server";
import { getEntry } from "@/lib/catalog";

// Thai is the default language and keeps the bare URLs (/, /games, /pc ...); English is /en/... .
// The app itself lives under app/[lang], so Thai URLs are rewritten (not redirected) to /th/... .
// We deliberately do NOT read Accept-Language: nobody gets redirected by their browser language.
//
// The language is also handed to app/global-not-found.tsx (which has no params) as a request header.
function withLang(request: NextRequest, lang: "th" | "en") {
  const headers = new Headers(request.headers);
  headers.set("x-keykura-lang", lang);
  return { request: { headers } };
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isEn = pathname === "/en" || pathname.startsWith("/en/");
  const lang = isEn ? "en" : "th";

  // Unknown game slug: rewrite to a path no route matches, so Next answers with its global 404 page
  // (app/global-not-found.tsx): real HTTP 404 + full HTML. A notFound() inside the slug page would only
  // run after the Cache Components shell was sent (status 200) and renders an error shell instead of HTML.
  const slug = /^(?:\/en)?\/games\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (slug && !getEntry(decodeURIComponent(slug))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${lang}/not-found`;
    return NextResponse.rewrite(url, withLang(request, lang));
  }

  // /en and /en/... are served as they are
  if (isEn) return NextResponse.next(withLang(request, "en"));

  // /th/... is never a public URL: send it to the canonical Thai URL (no duplicate pages)
  if (pathname === "/th" || pathname.startsWith("/th/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/th${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, withLang(request, "th"));
}

export const config = {
  // skip Next internals, API routes and any file with an extension (brand images, icon.svg, ...)
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
