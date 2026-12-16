// Renders public/brand/keykura-mark.svg to the PNG sizes that Google (Organization.logo) and the web manifest need.
// Run: node scripts/make-logo-png.mjs   (uses sharp, which ships with Next.js)
import sharp from "sharp";
import { readFileSync } from "node:fs";

const svg = readFileSync(new URL("../public/brand/keykura-mark.svg", import.meta.url));
for (const [size, name] of [[512, "keykura-logo-512.png"], [192, "keykura-logo-192.png"]]) {
  await sharp(svg, { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(new URL(`../public/brand/${name}`, import.meta.url).pathname);
}
