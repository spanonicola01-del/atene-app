// Funzioni pure sul testo: suddivisione in passaggi citabili e ricerca per parole chiave.
// La ricerca vera (full-text "italian" + vettoriale in Postgres) sostituirà `rankChunks`;
// la forma dei dati resta la stessa.

export interface PageText {
  page: number; // 1-based
  text: string;
}

export interface Chunk {
  ordinal: number;
  page: number;
  /** offset nel testo della pagina */
  start: number;
  end: number;
  text: string;
}

const MAX_CHARS = 900;

/** Spezza ogni pagina in passaggi per paragrafo, uniti fino a ~900 caratteri. Gli offset puntano al testo della pagina. */
export function chunkPages(pages: PageText[]): Chunk[] {
  const chunks: Chunk[] = [];
  for (const { page, text } of pages) {
    const paras: { start: number; end: number }[] = [];
    const re = /[^\n]+(?:\n(?!\s*\n)[^\n]+)*/g; // blocchi separati da righe vuote
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (m[0].trim()) paras.push({ start: m.index, end: m.index + m[0].length });
    }
    // start/end puntano esattamente al testo del passaggio, senza spazi ai bordi
    const push = (a: number, b: number) => {
      const raw = text.slice(a, b);
      const s0 = a + (raw.length - raw.trimStart().length);
      const e0 = b - (raw.length - raw.trimEnd().length);
      if (e0 > s0) chunks.push({ ordinal: chunks.length, page, start: s0, end: e0, text: text.slice(s0, e0) });
    };
    let cur: { start: number; end: number } | null = null;
    const flush = () => {
      if (!cur) return;
      push(cur.start, cur.end);
      cur = null;
    };
    for (const p of paras) {
      if (p.end - p.start > MAX_CHARS) {
        flush();
        // paragrafo troppo lungo: tagli per frase
        let s = p.start;
        while (s < p.end) {
          let e = Math.min(s + MAX_CHARS, p.end);
          if (e < p.end) {
            const dot = text.lastIndexOf(". ", e);
            if (dot > s + MAX_CHARS / 2) e = dot + 1;
          }
          push(s, e);
          s = e;
        }
        continue;
      }
      if (cur && p.end - cur.start > MAX_CHARS) flush();
      cur = cur ? { start: cur.start, end: p.end } : { ...p };
    }
    flush();
  }
  return chunks;
}

const STOP = new Set(
  ("a ad al alla alle allo agli ai anche che chi ci con contro cui da dal dalla dalle dei del della delle dello degli di " +
    "e ed è gli i il in la le lo loro ma mi ne nel nella nelle nello negli nei no non o per più può quale quali quando " +
    "quanto se si sia sono su sul sulla sulle tra fra un una uno questo questa questi queste quello quella come dove " +
    "essere ha hanno ho deve devono cosa valido valida")
    .split(" "),
);

export function normalize(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

// Suffissi italiani comuni, dal più lungo: "aggiornamento" e "aggiornato" diventano entrambi "aggiorn".
const SUFFIXES = [
  "amenti", "amento", "imenti", "imento", "azioni", "azione", "uzioni", "uzione", "mente",
  "abile", "ibile", "ando", "endo", "are", "ere", "ire", "ato", "ata", "ati", "ate", "ito", "ita", "iti", "ite",
];

/** Radice leggera per l'italiano: toglie un suffisso comune (se resta una radice di almeno 4 lettere), poi le vocali finali. */
export function stem(w: string): string {
  if (w.length <= 5 || /^\d/.test(w)) return w;
  for (const suf of SUFFIXES) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) return w.slice(0, -suf.length);
  }
  return w.replace(/[aeiou]+$/, "");
}

/** Parole significative, ridotte alla radice per unire singolare/plurale e parole della stessa famiglia. */
export function terms(s: string): string[] {
  return normalize(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map(stem);
}

export interface Ranked<T> {
  item: T;
  score: number;
}

/** BM25 semplificato. Restituisce solo i passaggi con almeno un termine in comune.
 * `minCoverage` (0-1): scarta i passaggi che contengono meno di questa quota del peso (idf) dei termini della domanda;
 * serve per dire "questo tema non c'è" quando un passaggio ha solo parole generiche in comune. */
export function rankChunks<T extends { text: string }>(query: string, items: T[], limit = 5, minCoverage = 0): Ranked<T>[] {
  const q = [...new Set(terms(query))];
  if (q.length === 0 || items.length === 0) return [];
  const docs = items.map((it) => terms(it.text));
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length || 1;
  const df = new Map(q.map((t) => [t, docs.filter((d) => d.includes(t)).length]));
  const idf = (t: string) => {
    const n = df.get(t) ?? 0;
    return Math.log(1 + (items.length - n + 0.5) / (n + 0.5));
  };
  const totalIdf = q.reduce((sum, t) => sum + idf(t), 0);
  const k1 = 1.2;
  const b = 0.75;
  return items
    .map((item, i) => {
      const d = docs[i];
      let score = 0;
      let covered = 0;
      for (const t of q) {
        const f = d.filter((w) => w === t).length;
        if (!f) continue;
        covered += idf(t);
        score += idf(t) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avg)));
      }
      return { item, score, coverage: totalIdf ? covered / totalIdf : 0 };
    })
    .filter((r) => r.score > 0 && r.coverage >= minCoverage)
    .map(({ item, score }) => ({ item, score }))
    .sort((a, b2) => b2.score - a.score)
    .slice(0, limit);
}

const ABBREV = new Set(["art", "artt", "n", "nn", "pag", "pagg", "co", "comma", "lett", "sig", "sigg", "dott", "avv", "ecc", "cfr", "c", "cc", "cp", "cpc", "cpp", "s", "ss", "sez", "sent", "ord", "rv", "es", "cass", "civ", "pen", "trib", "app", "cons", "cost", "reg", "dlgs", "lgs", "dl", "dpr", "l", "gu", "cit", "op", "vol", "cap", "par", "all", "doc"]);

/** Frasi con offset. Non spezza dopo abbreviazioni ("Art.", "n.", "c.c.") né prima di una cifra;
 * una riga breve senza punteggiatura finale (un titolo, es. "Art. 4 - Recesso") è una frase a sé. */
export function sentences(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let start = 0;
  const cut = (end: number) => {
    const raw = text.slice(start, end);
    const a = start + (raw.length - raw.trimStart().length);
    const b = end - (raw.length - raw.trimEnd().length);
    if (b > a) out.push({ start: a, end: b });
    start = end;
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\n") {
      const line = text.slice(text.lastIndexOf("\n", i - 1) + 1, i).trim();
      if (text[i + 1] === "\n" || (line.length > 0 && line.length < 60 && !/[.;:!?,]$/.test(line))) cut(i);
      continue;
    }
    if (!".;:!?".includes(ch)) continue;
    const next = text[i + 1];
    if (next !== undefined && !/\s/.test(next)) continue;
    if (ch === ".") {
      const word = normalize(text.slice(0, i).match(/([A-Za-zÀ-ÿ]+)$/)?.[1] ?? "");
      if (ABBREV.has(word)) continue;
      if (/^\s*\d/.test(text.slice(i + 1, i + 4)) && /\d$/.test(text.slice(0, i))) continue;
    }
    cut(i + 1);
  }
  cut(text.length);
  return out;
}

/** La frase del passaggio che contiene più termini della domanda: è quella che si cita ed evidenzia. */
export function bestSentence(query: string, text: string): { start: number; end: number; text: string } {
  const q = new Set(terms(query));
  const all = sentences(text);
  let best = { start: 0, end: text.length, hits: -1, i: -1 };
  all.forEach((s, i) => {
    const t = text.slice(s.start, s.end);
    const hits = terms(t).filter((w) => q.has(w)).length;
    if (hits > best.hits && t.length > 20) best = { ...s, hits, i };
  });
  // un titolo da solo non dice nulla: si cita con la frase che lo segue
  const head = text.slice(best.start, best.end);
  if (best.i >= 0 && best.i + 1 < all.length && head.length < 60 && !/[.;:!?]$/.test(head)) best.end = all[best.i + 1].end;
  return { start: best.start, end: best.end, text: text.slice(best.start, best.end) };
}
