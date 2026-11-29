// Riconosce i riferimenti normativi scritti in una domanda: "art. 27 l. 392/1978", "d.lgs. 196/2003",
// "art. 1571 c.c.", "regolamento (UE) 2016/679", "GDPR", "direttiva 95/46/CE". Funzione pura, nessuna rete.

export type ItKind = "LEGGE" | "DECRETO LEGISLATIVO" | "DECRETO-LEGGE" | "DECRETO DEL PRESIDENTE DELLA REPUBBLICA" | "REGIO DECRETO";
export interface ItRef {
  system: "it"; kind: ItKind; number: number; year: number; article: string | null; label: string;
  /** noti in anticipo per i codici: data di emanazione e numero di allegato nell'URN */
  date?: string; annex?: string;
}
export interface EuRef { system: "eu"; kind: "regolamento" | "direttiva" | "decisione"; celex: string; article: string | null; label: string }
export type NormRef = ItRef | EuRef;

// Codici: atti di base noti, per "art. 1571 c.c."
// (gli allegati sono verificati sulle API di Normattiva il 2026-11-29: c.c. :2, c.p.c. :1, c.p. :1)
const CODES: { re: RegExp; ref: Omit<ItRef, "article" | "label">; name: string }[] = [
  { re: /c\.\s?c\.|cod(?:ice)?\.?\s+civ(?:ile|\.)?/i, ref: { system: "it", kind: "REGIO DECRETO", number: 262, year: 1942, date: "1942-03-16", annex: "2" }, name: "c.c." },
  { re: /c\.\s?p\.\s?c\.|cod(?:ice)?\.?\s+(?:di\s+)?proc(?:edura|\.)?\s+civ(?:ile|\.)?/i, ref: { system: "it", kind: "REGIO DECRETO", number: 1443, year: 1940, date: "1940-10-28", annex: "1" }, name: "c.p.c." },
  { re: /c\.\s?p\.(?!\s?c)|cod(?:ice)?\.?\s+pen(?:ale|\.)?/i, ref: { system: "it", kind: "REGIO DECRETO", number: 1398, year: 1930, date: "1930-10-19", annex: "1" }, name: "c.p." },
];

const KINDS: { re: string; kind: ItKind; short: string }[] = [
  { re: "d\\.?\\s?lgs\\.?|decreto\\s+legislativo", kind: "DECRETO LEGISLATIVO", short: "d.lgs." },
  { re: "d\\.?\\s?l\\.(?!gs)|decreto[-\\s]legge", kind: "DECRETO-LEGGE", short: "d.l." },
  { re: "d\\.?\\s?p\\.?\\s?r\\.?|decreto\\s+del\\s+presidente\\s+della\\s+repubblica", kind: "DECRETO DEL PRESIDENTE DELLA REPUBBLICA", short: "d.p.r." },
  { re: "r\\.?\\s?d\\.|regio\\s+decreto", kind: "REGIO DECRETO", short: "r.d." },
  { re: "l\\.|legge", kind: "LEGGE", short: "l." },
];

const ART = "(?:art(?:icolo|t)?\\.?\\s*(\\d+(?:[-\\s]?(?:bis|ter|quater|quinquies|sexies|septies|octies))?)\\s*,?\\s*(?:comma\\s*\\d+\\s*,?\\s*)?(?:della|del|dell'|d\\.)?\\s*)?";
// "392/1978", "n. 392 del 1978", "392 del 27 luglio 1978"
const NUM = "(?:n\\.?\\s*)?(\\d{1,5})\\s*(?:/|del(?:l')?\\s+(?:\\d{1,2}\\s+\\w+\\s+)?)\\s*(\\d{4}|\\d{2})\\b";

const fullYear = (y: string) => (y.length === 4 ? Number(y) : Number(y) > 30 ? 1900 + Number(y) : 2000 + Number(y));
const artNorm = (a?: string) => (a ? a.toLowerCase().replace(/[-\s]/g, "") : null);

export function parseReferences(text: string): NormRef[] {
  const out: NormRef[] = [];
  const seen = new Set<string>();
  const push = (r: NormRef) => {
    const key = r.system === "it" ? `${r.kind}|${r.number}|${r.year}|${r.article}` : `${r.celex}|${r.article}`;
    if (!seen.has(key)) { seen.add(key); out.push(r); }
  };

  // leggi e decreti italiani
  for (const k of KINDS) {
    // la sigla non deve essere preceduta da lettera o punto: "l." dentro "d.l." non è una legge
    const re = new RegExp(`${ART}(?<![\\w.])(?:${k.re})\\s*${NUM}`, "gi");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const art = artNorm(m[1]);
      const number = Number(m[2]);
      const year = fullYear(m[3]);
      if (year < 1861 || year > new Date().getFullYear()) continue;
      push({ system: "it", kind: k.kind, number, year, article: art, label: `${art ? `art. ${art} ` : ""}${k.short} ${number}/${year}` });
    }
  }
  // articoli dei codici
  for (const c of CODES) {
    const re = new RegExp(`art(?:icolo|t)?\\.?\\s*(\\d+(?:[-\\s]?(?:bis|ter|quater|quinquies|sexies))?)\\s*,?\\s*(?:comma\\s*\\d+\\s*,?\\s*)?(?:del\\s+|dei\\s+)?(?:${c.re.source})`, "gi");
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const art = artNorm(m[1]);
      push({ ...c.ref, article: art, label: `art. ${art} ${c.name}` });
    }
  }
  // Unione europea
  const eu = /(?:art(?:icolo)?\.?\s*(\d+)\s*(?:del\s+)?)?(regolamento|reg\.|direttiva|dir\.|decisione)\s*(?:\((?:UE|CE|CEE)\)\s*|(?:UE|CE|CEE)\s+)?(?:n\.\s*)?(\d{2,4})\/(\d{1,4})(?:\/(?:UE|CE|CEE))?/gi;
  for (let m = eu.exec(text); m; m = eu.exec(text)) {
    const kind = /^reg/i.test(m[2]) ? "regolamento" : /^dir/i.test(m[2]) ? "direttiva" : "decisione";
    // dal 2015 "anno/numero" (2016/679); prima, per le direttive, "anno/numero/CE" (95/46/CE); per i regolamenti "numero/anno" (1215/2012)
    let year: number, num: number;
    const a = m[3], b = m[4];
    if (a.length === 4 && Number(a) >= 1950 && (Number(a) >= 2015 || kind !== "regolamento")) { year = Number(a); num = Number(b); }
    else if (b.length === 4) { year = Number(b); num = Number(a); }
    else { year = fullYear(a); num = Number(b); }
    const letter = kind === "regolamento" ? "R" : kind === "direttiva" ? "L" : "D";
    const celex = `3${year}${letter}${String(num).padStart(4, "0")}`;
    push({ system: "eu", kind, celex, article: m[1] ?? null, label: `${m[1] ? `art. ${m[1]} ` : ""}${kind} ${year}/${num}` });
  }
  if (/\bGDPR\b|regolamento generale sulla protezione dei dati/i.test(text)) {
    const art = text.match(/art(?:icolo)?\.?\s*(\d+)\s*(?:del\s+)?GDPR/i)?.[1] ?? null;
    push({ system: "eu", kind: "regolamento", celex: "32016R0679", article: art, label: `${art ? `art. ${art} ` : ""}GDPR (regolamento 2016/679)` });
  }
  return out;
}

/** URN NIR dell'atto o dell'articolo. Serve la data di emanazione (AAAA-MM-GG). */
export function urnNir(kind: ItKind, date: string, number: number, article: string | null, annex?: string): string {
  const t: Record<ItKind, string> = {
    "LEGGE": "legge", "DECRETO LEGISLATIVO": "decreto.legislativo", "DECRETO-LEGGE": "decreto.legge",
    "DECRETO DEL PRESIDENTE DELLA REPUBBLICA": "presidente.repubblica:decreto", "REGIO DECRETO": "regio.decreto",
  };
  return `urn:nir:stato:${t[kind]}:${date};${number}${annex ? `:${annex}` : ""}${article ? `~art${article}` : ""}`;
}

/** Link permanente Normattiva all'atto o all'articolo. */
export const normattivaUrn = (kind: ItKind, date: string, number: number, article: string | null, annex?: string) =>
  `https://www.normattiva.it/uri-res/N2Ls?${urnNir(kind, date, number, article, annex)}`;

export const eurlexUrl = (celex: string) => `https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:${celex}`;
