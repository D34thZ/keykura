import type { FullConfig } from "@playwright/test";

/**
 * Warm-up for a freshly started `next start`: the first requests to a route that depends on the proxy rewrite
 * (unknown game slug -> rewrite to the global 404 page) were seen answering 200 on a cold server (CI, phone project).
 * Hit those routes until they answer with their real status, so tests start against a warm server and a
 * server that never answers 404 fails here with a clear message instead of as a random test flake.
 */
const EXPECT: [string, number][] = [
  ["/", 200],
  ["/en", 200],
  ["/games/this-game-does-not-exist", 404],
  ["/en/games/this-game-does-not-exist", 404],
  ["/this-page-does-not-exist", 404],
  ["/games/mario-kart-world", 200],
];

export default async function globalSetup(config: FullConfig) {
  const base = config.projects[0].use.baseURL ?? "http://localhost:3100";
  for (const [path, want] of EXPECT) {
    let got = 0;
    for (let i = 0; i < 20; i++) {
      got = (await fetch(base + path)).status;
      if (got === want) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (got !== want) throw new Error(`Warm-up: GET ${path} answered ${got}, expected ${want} after 20 tries`);
  }
}
