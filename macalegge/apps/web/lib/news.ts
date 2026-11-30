// Novità dalle fonti pubbliche: sommari RSS ufficiali della Gazzetta Ufficiale (Serie Generale, 1a Serie speciale
// Corte costituzionale, 2a Serie speciale Unione europea). La Gazzetta consente la riproduzione citando la fonte e il
// carattere non autentico e gratuito dei testi: la pagina lo dice. Si mostrano solo titolo, sommario e link.
import { decodeEntities } from "./caselaw/sources";

export const GU_SERIES = {
  SG: { label: "Gazzetta Ufficiale · Serie Generale", short: "Leggi e decreti" },
  S1: { label: "Gazzetta Ufficiale · 1a Serie speciale", short: "Corte costituzionale" },
  S2: { label: "Gazzetta Ufficiale · 2a Serie speciale", short: "Unione europea" },
} as const;
export type GuSeries = keyof typeof GU_SERIES;

export interface NewsItem { title: string; summary: string; url: string; date: string | null }
export interface NewsFeed { issue: string | null; items: NewsItem[] }

const tag = (xml: string, name: string) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1].replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1") : null;
};
const clean = (s: string) => decodeEntities(s).replace(/\s+/g, " ").trim();

/** Legge un sommario RSS della Gazzetta. Solo link al sito della Gazzetta (https); il resto si scarta. */
export function parseGuRss(xml: string): NewsFeed {
  const channel = xml.split(/<item>/i)[0];
  const desc = tag(channel, "description");
  const issue = desc ? clean(desc).replace(/^Gazzetta Ufficiale - /, "") : null;
  const items: NewsItem[] = [];
  for (const block of xml.split(/<item>/i).slice(1)) {
    const title = tag(block, "title");
    const link = tag(block, "link");
    if (!title || !link) continue;
    let url: URL;
    try { url = new URL(decodeEntities(link.trim())); } catch { continue; }
    if (!/(^|\.)gazzettaufficiale\.it$/.test(url.hostname)) continue;
    url.protocol = "https:";
    const pub = tag(block, "pubDate");
    const d = pub ? new Date(pub) : null;
    items.push({
      title: clean(title),
      // il codice redazionale finale "(26G00244)" non serve a chi legge
      summary: clean(tag(block, "content:encoded") ?? tag(block, "description") ?? "").replace(/\s*\(\d{2}[A-Z]\d{5}\)\s*$/, ""),
      url: url.toString(),
      date: d && !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null,
    });
  }
  return { issue, items };
}

const TTL = 30 * 60 * 1000;
const cache = new Map<GuSeries, { at: number; feed: NewsFeed }>();

/** Sommario di una serie, tenuto in memoria per 30 minuti. Se la Gazzetta non risponde: l'ultimo letto, o un errore. */
export async function guFeed(series: GuSeries, now = Date.now()): Promise<NewsFeed & { stale: boolean }> {
  const hit = cache.get(series);
  if (hit && now - hit.at < TTL) return { ...hit.feed, stale: false };
  try {
    const res = await fetch(`https://www.gazzettaufficiale.it/rss/${series}`, {
      headers: { "user-agent": "Macalegge (studio legale, uso interno)" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`risposta ${res.status}`);
    const feed = parseGuRss(await res.text());
    cache.set(series, { at: now, feed });
    return { ...feed, stale: false };
  } catch (e) {
    console.error(`novità: Gazzetta Ufficiale ${series} non raggiungibile:`, e instanceof Error ? e.message : e);
    if (hit) return { ...hit.feed, stale: true };
    throw e;
  }
}
