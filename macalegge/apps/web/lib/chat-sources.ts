import { countArticles, countByGroup } from "./caselaw/store";
import type { SourceInfo } from "@/components/sources-picker";

/** Fonti disponibili per la chat, con quanto contengono. */
export async function chatSources(readyDocs: number): Promise<SourceInfo[]> {
  let c = { corte_costituzionale: 0, giustizia_amministrativa: 0, giustizia_sportiva: 0 };
  let articles = 0;
  try { c = await countByGroup(); } catch (e) { console.error("indice giurisprudenza non disponibile:", e); }
  try { articles = Object.values(await countArticles()).reduce((x, y) => x + y, 0); } catch { /* resta la consultazione al momento */ }
  return [
    { key: "docs", label: "Documenti della pratica", count: readyDocs, unit: "documenti pronti" },
    articles
      ? { key: "normativa", label: "Leggi e regolamenti", count: articles, unit: "articoli dei codici",
          note: "Costituzione, codici civile, penale, di procedura, del processo amministrativo, contratti pubblici, consumo, privacy e GDPR per argomento; altre leggi e atti UE se scrivi il riferimento" }
      : { key: "normativa", label: "Leggi e regolamenti", count: -1, unit: "", note: "Normattiva ed EUR-Lex, consultati al momento: scrivi il riferimento, es. art. 1571 c.c." },
    { key: "corte_costituzionale", label: "Corte costituzionale", count: c.corte_costituzionale, unit: "pronunce", note: "testo integrale" },
    { key: "giustizia_amministrativa", label: "Giustizia amministrativa", count: c.giustizia_amministrativa, unit: "provvedimenti", note: "TAR, CdS, CGARS: dati di riepilogo" },
    { key: "giustizia_sportiva", label: "Giustizia sportiva", count: c.giustizia_sportiva, unit: "decisioni", note: "Collegio di Garanzia CONI" },
  ];
}
