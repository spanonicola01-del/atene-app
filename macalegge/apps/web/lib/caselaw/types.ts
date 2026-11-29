// Tipi e funzioni pure della giurisprudenza: usabili anche nel browser (nessun accesso a file o database).

export type Court =
  | "corte_costituzionale" | "tar" | "consiglio_di_stato" | "cgars"
  | "cassazione_civile" | "cassazione_penale" | "coni_collegio_garanzia" | "giustizia_federale";

/** Gruppi di fonti come appaiono nel pannello Ricerca. */
export const SOURCE_GROUPS = {
  corte_costituzionale: { label: "Corte costituzionale", courts: ["corte_costituzionale"] as Court[] },
  giustizia_amministrativa: { label: "Giustizia amministrativa", courts: ["tar", "consiglio_di_stato", "cgars"] as Court[] },
  giustizia_sportiva: { label: "Giustizia sportiva", courts: ["coni_collegio_garanzia", "giustizia_federale"] as Court[] },
} as const;
export type SourceGroup = keyof typeof SOURCE_GROUPS;

export interface Decision {
  id: string;               // es. "corte_costituzionale:2025:1"
  court: Court;
  seat: string;             // "Corte costituzionale", "TAR TOSCANA - FIRENZE", "Collegio di Garanzia dello Sport"
  section: string | null;
  decision_type: string;    // sentenza, ordinanza, decisione
  number: string;
  year: number;
  published_on: string | null; // AAAA-MM-GG
  appeal_number: string | null;
  subject: string | null;   // oggetto del ricorso / epigrafe
  outcome: string | null;   // esito / dispositivo
  source_url: string | null;
  dataset: string;          // provenienza
  full_text: string | null; // solo se pubblicato come dato aperto o letto alla fonte
  ecli: string | null;
  /** massime ufficiali (Corte costituzionale); non è una colonna: sta nella tabella headnotes */
  headnotes?: Headnote[];
}

export interface Headnote { number: string; title: string; text: string }

/** Etichetta di citazione: "Corte cost., sent. n. 1/2025", "TAR Toscana - Firenze, Sez. III, sent. n. 162/2026". */
export function citeLabel(d: Decision): string {
  const kind = d.decision_type.toLowerCase().startsWith("ord") ? "ord." : d.decision_type.toLowerCase().startsWith("dec") ? "dec." : "sent.";
  if (d.court === "corte_costituzionale") return `Corte cost., ${kind} n. ${d.number}/${d.year}`;
  if (d.court === "coni_collegio_garanzia") return `Coll. Garanzia Sport, ${kind} n. ${d.number}/${d.year}`;
  // sede e sezione sono già normalizzate all'importazione ("TAR Toscana - Firenze", "Sezione Terza")
  return `${d.seat}${d.section ? `, ${d.section}` : ""}, ${kind} n. ${d.number}/${d.year}`;
}
