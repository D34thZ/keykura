import type { Locale } from "@/i18n/config";
import { getDictionary } from "@/i18n";

/** Round-1 placeholder: shown on /en/... pages whose content is still Thai. Remove per page when it gets translated. */
export function UntranslatedNote({ lang }: { lang: Locale }) {
  if (lang === "th") return null;
  return (
    <div className="container" style={{ paddingTop: 16 }}>
      <p
        role="note"
        lang="en"
        style={{
          margin: 0, padding: "0.6rem 1rem", borderRadius: "var(--radius-pill, 999px)",
          background: "var(--bg-soft)", color: "var(--ink-2)", fontSize: "0.9rem", width: "fit-content", maxWidth: "100%",
        }}
      >
        {getDictionary(lang).common.untranslated}
      </p>
    </div>
  );
}
