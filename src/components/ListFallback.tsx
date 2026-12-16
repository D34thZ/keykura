import type { ReactNode } from "react";
import s from "@/app/[lang]/games/games.module.css";

/**
 * Suspense fallback for the filterable lists. The browsers read ?filters on the client, so the server
 * cannot know them. We must not paint the unfiltered list (it flashes cards the filter would remove),
 * so users see a loading note. The full list stays in the HTML inside a `hidden` block for crawlers / no-JS.
 */
export function ListFallback({ loading, children }: { loading: string; children: ReactNode }) {
  return (
    <>
      <p className={s.count} data-testid="list-loading">{loading}</p>
      <div className={s.skeleton} aria-hidden="true" />
      <div hidden data-testid="list-static">{children}</div>
    </>
  );
}
