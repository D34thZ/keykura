"use client";

import { useLayoutEffect } from "react";

/** global-not-found.tsx has a static <html lang="th">; this fixes it for the English 404 once the page hydrates. */
export function HtmlLang({ lang }: { lang: string }) {
  useLayoutEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  return null;
}
