"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { NAV } from "@/data/site";
import { localeHref, type Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/th";
import { LanguageSwitch } from "./LanguageSwitch";
import styles from "./SiteHeader.module.css";

type Props = { lang: Locale; t: Pick<Dictionary, "header" | "nav"> };

export function SiteHeader({ lang, t }: Props) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const h = t.header;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    document.documentElement.style.overflow = open ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`${styles.header} ${scrolled ? styles.scrolled : ""}`}>
      <div className={`container ${styles.bar}`}>
        <Link href={localeHref(lang, "/")} className={styles.brand} aria-label={h.homeAria} onClick={() => setOpen(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/keykura-mark.svg" alt="" width={34} height={34} />
          <span>Keykura</span>
        </Link>

        <nav className={styles.nav} aria-label={h.navMain}>
          {NAV.map((n) => (
            <Link key={n.href} href={localeHref(lang, n.href)} className={styles.link}>
              {t.nav[n.key]}
            </Link>
          ))}
        </nav>

        <div className={styles.actions}>
          <Link href={localeHref(lang, "/games#search")} className={styles.search} aria-label={h.search}>
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M20 20l-4-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <span className={styles.searchText}>{h.search}</span>
          </Link>
          {/* always visible (also on phones, next to the burger) */}
          <LanguageSwitch text={h.switchText} ariaLabel={h.switchAria} target={h.switchLang as Locale} onNavigate={() => setOpen(false)} />
          <button
            className={styles.burger}
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? h.closeMenu : h.openMenu}
            onClick={() => setOpen((v) => !v)}
          >
            <span /><span />
          </button>
        </div>
      </div>

      <div id="mobile-menu" className={`${styles.sheet} ${open ? styles.sheetOpen : ""}`} hidden={!open}>
        <nav className="container" aria-label={h.navMobile}>
          {NAV.map((n, i) => (
            <Link
              key={n.href}
              href={localeHref(lang, n.href)}
              className={styles.sheetLink}
              style={{ ["--i" as string]: i }}
              onClick={() => setOpen(false)}
            >
              {t.nav[n.key]}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}
