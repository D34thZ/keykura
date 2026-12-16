"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { localeHref, stripLocale, type Locale } from "@/i18n/config";
import styles from "./SiteHeader.module.css";

type Props = { text: string; ariaLabel: string; target: Locale; onNavigate?: () => void };

/** Takes the reader to the same page in the other language, keeping ?query and #hash. Never automatic. */
export function LanguageSwitch({ text, ariaLabel, target, onNavigate }: Props) {
  const pathname = usePathname();
  // query + hash are only known in the browser; the static HTML uses the bare path and is upgraded after mount
  const [tail, setTail] = useState("");
  useEffect(() => {
    const update = () => setTail(window.location.search + window.location.hash);
    update();
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, [pathname]);

  // the Thai URL has no prefix; strip either prefix defensively, then add the target's
  const href = localeHref(target, stripLocale(pathname) + tail);
  return (
    <Link href={href} hrefLang={target} lang={target} aria-label={ariaLabel} className={styles.langSwitch} onClick={onNavigate} prefetch={false}>
      {text}
    </Link>
  );
}
