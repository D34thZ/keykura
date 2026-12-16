import { NextResponse, type NextRequest } from "next/server";
import { getEntry } from "@/lib/catalog";

// Thai is the default language and keeps the bare URLs (/, /games, /pc ...); English is /en/... .
// The app itself lives under app/[lang], so Thai URLs are rewritten (not redirected) to /th/... .
// We deliberately do NOT read Accept-Language: nobody gets redirected by their browser language.
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isEn = pathname === "/en" || pathname.startsWith("/en/");

  // Unknown game slug: answer with a real 404 status (see app/[lang]/[...rest]/page.tsx)
  const slug = /^(?:\/en)?\/games\/([^/]+)\/?$/.exec(pathname)?.[1];
  if (slug && !getEntry(decodeURIComponent(slug))) {
    const url = request.nextUrl.clone();
    url.pathname = `/${isEn ? "en" : "th"}/not-found`;
    return NextResponse.rewrite(url);
  }

  // /en and /en/... are served as they are
  if (isEn) return NextResponse.next();

  // /th/... is never a public URL: send it to the canonical Thai URL (no duplicate pages)
  if (pathname === "/th" || pathname.startsWith("/th/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }

  const url = request.nextUrl.clone();
  url.pathname = `/th${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  // skip Next internals, API routes and any file with an extension (brand images, icon.svg, ...)
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
