// Find a publisher's official YouTube channel from the RAW HTML of its official site (issue #93).
// Only channels the official site itself links to are used; nothing is guessed. Erasable syntax only (Node runs it directly).
import type { Channel, GetJson, Quota } from "./youtube.ts";

export type ChannelRef = { kind: "id" | "handle" | "user" | "custom"; value: string };
export type Fetched = { html: string; url: string } | null;
export type FetchHtml = (url: string) => Promise<Fetched>;

const YT_HOST = /^(?:www\.|m\.)?youtube\.com$/i;
const CHANNEL_ID = /^UC[\w-]{22}$/;

function decode(v: string): string {
  return v.replace(/&amp;/gi, "&").replace(/&#0*38;/g, "&").replace(/&#x2F;|&#0*47;/gi, "/").replace(/&quot;/gi, '"');
}

/** Every href="..." / href='...' / href=value in the raw HTML (attribute values only, never free text). */
export function extractHrefs(html: string): string[] {
  const out: string[] = [];
  const re = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
  for (let m; (m = re.exec(html)); ) out.push(decode((m[1] ?? m[2] ?? m[3] ?? "").trim()));
  return out;
}

/** A YouTube channel reference from a link, or null (single videos, playlists, shorts, search ... are NOT channels). */
export function channelRef(href: string): ChannelRef | null {
  let u: URL;
  try {
    u = new URL(href.startsWith("//") ? `https:${href}` : href);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !YT_HOST.test(u.hostname)) return null;
  let path = u.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    /* keep raw */
  }
  const seg = path.split("/").filter(Boolean);
  if (seg.length === 0) return null;
  if (seg[0].startsWith("@")) return seg[0].length > 1 ? { kind: "handle", value: seg[0] } : null;
  if (seg[0] === "channel") return seg[1] && CHANNEL_ID.test(seg[1]) ? { kind: "id", value: seg[1] } : null;
  if (seg[0] === "user") return seg[1] ? { kind: "user", value: seg[1] } : null;
  if (seg[0] === "c") return seg[1] ? { kind: "custom", value: seg[1] } : null;
  return null; // watch, playlist, shorts, embed, results, live, feed, @-less /name ...
}

/** Distinct channel refs in page order. */
export function extractChannelRefs(html: string): ChannelRef[] {
  const seen = new Set<string>();
  const out: ChannelRef[] = [];
  for (const h of extractHrefs(html)) {
    const r = channelRef(h);
    if (!r) continue;
    const k = `${r.kind}:${r.value.toLowerCase()}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

const SOCIAL_PAGE = /footer|social|follow|connect|community|about|contact|press|media|newsletter/i;
/** Same-host links worth one extra look when the home page has no YouTube link (max 3). */
export function sameSiteCandidates(html: string, base: string): string[] {
  const host = new URL(base).hostname.replace(/^www\./, "");
  const out: string[] = [];
  for (const h of extractHrefs(html)) {
    let u: URL;
    try {
      u = new URL(h, base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== host || !SOCIAL_PAGE.test(u.pathname)) continue;
    u.hash = "";
    const s = u.toString();
    if (s !== base && !out.includes(s)) out.push(s);
    if (out.length >= 3) break;
  }
  return out;
}

const REGIONAL = /\b(japan|jp|asia|korea|kr|latam|latino|latin|brasil|brazil|france|fran[cç]ais|deutschland|germany|espa[nñ]a|italia|russia|turk|china|taiwan|hong ?kong|india|thailand|australia|nordic|polska|benelux|ee|uk)\b/i;
/** Brand-main channel: English/global title wins (no non-Latin script, no regional word); ties keep page order. */
export function pickMain<T extends { title: string }>(list: T[]): T | undefined {
  const score = (t: string) => (/[^\u0000-ɏ]/.test(t) ? 2 : 0) + (REGIONAL.test(t) ? 1 : 0);
  return [...list.map((c, i) => ({ c, i }))].sort((a, b) => score(a.c.title) - score(b.c.title) || a.i - b.i)[0]?.c;
}

type Resolved = { id: string; title: string; ref: ChannelRef };
async function resolve(get: GetJson, ref: ChannelRef, quota: Quota): Promise<Resolved | null> {
  const params: Record<string, string>[] =
    ref.kind === "id" ? [{ id: ref.value }] : ref.kind === "handle" ? [{ forHandle: ref.value }] : ref.kind === "user" ? [{ forUsername: ref.value }] : [{ forHandle: `@${ref.value}` }, { forUsername: ref.value }]; // /c/<name>: YouTube's own lookup of the name the site linked
  for (const p of params) {
    const r = await get("channels", { part: "id,snippet", ...p });
    quota.units += 1;
    const it = r.items?.[0];
    if (typeof it?.id === "string") return { id: it.id, title: String(it.snippet?.title ?? ref.value), ref };
  }
  return null;
}

/** Looks for the channel on `site` (+ up to 3 footer/social pages of the same host). Returns the chosen channel or null with a reason logged. */
export async function discoverChannel(get: GetJson, fetchHtml: FetchHtml, c: Channel, quota: Quota, log: (m: string) => void = console.log): Promise<Channel | null> {
  const site = c.officialSite!;
  const page = await fetchHtml(site);
  if (!page) {
    log(`  ${c.name}: NOT verified - ${site} could not be fetched (skipped)`);
    return null;
  }
  let refs = extractChannelRefs(page.html);
  let from = page.url;
  if (refs.length === 0) {
    for (const next of sameSiteCandidates(page.html, page.url)) {
      const p2 = await fetchHtml(next);
      refs = p2 ? extractChannelRefs(p2.html) : [];
      if (refs.length) {
        from = p2!.url;
        break;
      }
    }
  }
  if (refs.length === 0) {
    log(`  ${c.name}: NOT verified - no youtube.com channel link in the HTML of ${site} (skipped)`);
    return null;
  }
  const resolved: Resolved[] = [];
  for (const r of refs) {
    const x = await resolve(get, r, quota);
    if (x && !resolved.some((o) => o.id === x.id)) resolved.push(x);
    else if (!x) log(`  ${c.name}: link ${r.kind}:${r.value} did not resolve to a channel (ignored)`);
  }
  const main = pickMain(resolved);
  if (!main) {
    log(`  ${c.name}: NOT verified - no linked channel resolved (skipped)`);
    return null;
  }
  if (resolved.length > 1) log(`  ${c.name}: ${resolved.length} channels linked: ${resolved.map((x) => `${x.title} (${x.id})`).join(", ")} -> using "${main.title}"`);
  log(`  ${c.name}: verified -> ${main.title} (${main.id}) via ${from}`);
  return { ...c, channelId: main.id, name: c.name, verifiedBy: `${from} (links to youtube.com ${main.ref.kind} ${main.ref.value}; resolved at run time)` };
}

/** Channels with an officialSite and no channelId are discovered; everything else passes through. Logs a verified / not-verified summary. */
export async function resolveOfficialSites(get: GetJson, fetchHtml: FetchHtml, channels: Channel[], quota: Quota, log: (m: string) => void = console.log): Promise<Channel[]> {
  const out: Channel[] = [];
  const ok: string[] = [];
  const no: string[] = [];
  for (const c of channels) {
    if (c.channelId || c.forUsername || c.forHandle || !c.officialSite) {
      out.push(c);
      continue;
    }
    let r: Channel | null = null;
    try {
      r = await discoverChannel(get, fetchHtml, c, quota, log);
    } catch (e) {
      log(`  ${c.name}: NOT verified - ${(e as Error).message} (skipped)`);
    }
    if (r) {
      out.push(r);
      ok.push(c.name);
    } else no.push(c.name);
  }
  log(`official sites: verified ${ok.length} [${ok.join(", ")}]; not verified ${no.length} [${no.join(", ")}]`);
  return out;
}

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
/** Plain fetch with a normal browser User-Agent; on a block (403/429/5xx or network error) falls back to a rendered page via Playwright when available. */
export function makeFetchHtml(opts: { playwright?: boolean } = { playwright: true }): { fetchHtml: FetchHtml; close: () => Promise<void> } {
  let browser: { newPage(o?: object): Promise<any>; close(): Promise<void> } | null = null; // eslint-disable-line @typescript-eslint/no-explicit-any
  let pwFailed = false;
  const render = async (url: string): Promise<Fetched> => {
    if (!opts.playwright || pwFailed) return null;
    try {
      if (!browser) {
        const { chromium } = await import("@playwright/test");
        browser = await chromium.launch({ executablePath: process.env.PW_CHROME || undefined });
      }
      const pg = await browser!.newPage({ userAgent: UA });
      try {
        await pg.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
        await pg.waitForTimeout(1500);
        return { html: await pg.content(), url: pg.url() };
      } finally {
        await pg.close();
      }
    } catch {
      pwFailed = true;
      return null;
    }
  };
  const fetchHtml: FetchHtml = async (url) => {
    try {
      const res = await fetch(url, { headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml", "accept-language": "en-US,en;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(30000) });
      if (res.ok) return { html: await res.text(), url: res.url || url };
    } catch {
      /* fall through to the rendered page */
    }
    return render(url);
  };
  return { fetchHtml, close: async () => void (await browser?.close()) };
}
