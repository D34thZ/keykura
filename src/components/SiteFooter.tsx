import Link from "next/link";
import { NAV, SOCIAL } from "@/data/site";
import { getDictionary, localeHref, type Locale } from "@/i18n";
import styles from "./SiteFooter.module.css";

export function SiteFooter({ lang }: { lang: Locale }) {
  const t = getDictionary(lang);
  return (
    <footer className={styles.footer}>
      <div className={`container ${styles.grid}`}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/keykura-mark.svg" alt="" width={40} height={40} />
          <div>
            <strong>Keykura (คีย์คุระ)</strong>
            <p>{t.footer.tagline}</p>
          </div>
        </div>
        <nav aria-label={t.footer.linksAria} className={styles.links}>
          {NAV.map((n) => (
            <Link key={n.href} href={localeHref(lang, n.href)}>{t.nav[n.key]}</Link>
          ))}
          <a href={SOCIAL.facebook} target="_blank" rel="noopener">Facebook</a>
        </nav>
      </div>
      <div className={`container ${styles.legal}`}>
        <p>{t.footer.disclaimer}</p>
        <p>© Keykura</p>
      </div>
    </footer>
  );
}
