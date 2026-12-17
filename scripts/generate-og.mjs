// Also writes src/lib/slugs.generated.json.
// Pre-renders every Open Graph card (1200×630 PNG) into public/og/ (Thai) and public/en/og/ (English) before `next build`.
// Why: rendering them at request/build time through Next's route handlers bundles @vercel/og (satori + resvg + yoga wasm,
// ~0.5 MB raw) into the Cloudflare Worker. As plain static files they cost the Worker nothing.
// URLs: Thai /og/<name>.png (no /th), English /en/og/<name>.png. <name> = home | switch2 | games | editions | playstation | pc | xbox | about | games/<slug>.
// The card design lives in src/lib/og.tsx (unchanged); this script only bundles it with esbuild (already installed by wrangler) and runs it in Node.
import { build } from "esbuild";
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);

const root = process.cwd();
const tmp = join(root, "node_modules/.cache/keykura-og");
mkdirSync(tmp, { recursive: true });
const entry = join(tmp, "entry.tsx");
writeFileSync(
  entry,
  `export { pageCard, gameCard } from "${join(root, "src/lib/og.tsx").replaceAll("\\", "/")}";
export { getDictionary } from "${join(root, "src/i18n/index.ts").replaceAll("\\", "/")}";
export { CATALOG } from "${join(root, "src/lib/catalog.ts").replaceAll("\\", "/")}";
`,
);
const outfile = join(tmp, "entry.mjs");
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  tsconfig: join(root, "tsconfig.json"),
  // Node ESM cannot resolve extension-less `next/og`, `next/navigation`, ...: point them at the real files and keep them out of the bundle.
  plugins: [
    {
      name: "next-external",
      setup(b) {
        b.onResolve({ filter: /^next(\/|$)/ }, (args) => ({
          path: pathToFileURL(require.resolve(args.path === "next/og" ? "next/dist/compiled/@vercel/og/index.node.js" : args.path)).href,
          external: true,
        }));
      },
    },
  ],
  external: ["react", "react/*", "react-dom", "react-dom/*"],
  logLevel: "warning",
});
const { pageCard, gameCard, getDictionary, CATALOG } = await import(pathToFileURL(outfile).href);

// Tiny slug list for src/proxy.ts (runs on every request): lets it answer 404 for unknown games without importing the whole catalog.
writeFileSync(join(root, "src/lib/slugs.generated.json"), JSON.stringify(CATALOG.map((e) => e.slug)));
// Self-hosted web font files (src/app/fonts.css) so they can be preloaded at a stable URL.
mkdirSync(join(root, "public/fonts"), { recursive: true });
const fontDir = join(root, "node_modules/@fontsource-variable/anuphan/files");
for (const f of readdirSync(fontDir)) if (/^anuphan-[a-z-]+-wght-normal\.woff2$/.test(f)) copyFileSync(join(fontDir, f), join(root, "public/fonts", f));
if (process.argv.includes("--slugs-only")) process.exit(0);

const outRoot = { th: join(root, "public/og"), en: join(root, "public/en/og") };
for (const dir of Object.values(outRoot)) rmSync(dir, { recursive: true, force: true });

async function save(lang, name, response) {
  const file = join(outRoot[lang], `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.from(await response.arrayBuffer()));
}

let count = 0;
for (const lang of ["th", "en"]) {
  const t = getDictionary(lang);
  const pages = {
    home: pageCard(t.meta.siteTitle),
    switch2: pageCard(t.games.title),
    games: pageCard(t.allGames.title),
    editions: pageCard(t.editionsPage.title),
    playstation: pageCard(t.ps5.title, "PlayStation 5", "blue"),
    pc: pageCard(t.pc.title, "PC · Steam", "black"),
    xbox: pageCard(t.xbox.title, "Xbox", "green"),
    about: pageCard(t.about.title),
  };
  for (const [name, res] of Object.entries(pages)) {
    await save(lang, name, res);
    count++;
  }
  for (const e of CATALOG) {
    await save(lang, `games/${e.slug}`, gameCard(e.slug, lang));
    count++;
  }
}
console.log(`generate-og: wrote ${count} images`);
