// Playbook di esempio scritto per questo progetto (nessun testo preso da altri prodotti).
import type { PlaybookInputT } from "./review-types";

let n = 0;
const id = (p: string) => `${p}-${++n}`;
const rules = (...t: string[]) => t.map((text) => ({ id: id("r"), text }));

export const SAMPLE_PLAYBOOK: PlaybookInputT = {
  name: "Locazione commerciale, lato conduttore",
  description: "Esempio: cosa controllare in un contratto di locazione ad uso commerciale quando si assiste il conduttore.",
  practice_area: "Locazioni",
  topics: [
    {
      id: id("t"), name: "Durata",
      positions: [
        { id: id("p"), kind: "starting", ideal_language: "La locazione ha durata di sei anni, rinnovabile tacitamente per altri sei.",
          rules: rules("La durata iniziale è di almeno sei anni.", "È previsto il rinnovo tacito alla prima scadenza.") },
        { id: id("p"), kind: "not_acceptable", ideal_language: null,
          rules: rules("La durata iniziale è inferiore a sei anni.") },
      ],
    },
    {
      id: id("t"), name: "Recesso",
      positions: [
        { id: id("p"), kind: "starting", ideal_language: null,
          rules: rules("Il conduttore può recedere per gravi motivi con preavviso non superiore a sei mesi.") },
        { id: id("p"), kind: "fallback", ideal_language: null,
          rules: rules("Il conduttore può recedere per gravi motivi con preavviso non superiore a dodici mesi.") },
        { id: id("p"), kind: "not_acceptable", ideal_language: null,
          rules: rules("Il locatore può recedere liberamente prima della scadenza.") },
      ],
    },
    {
      id: id("t"), name: "Canone e aggiornamento",
      positions: [
        { id: id("p"), kind: "starting", ideal_language: null,
          rules: rules("Il canone è indicato in cifre.", "L'aggiornamento annuale non supera il 75% della variazione ISTAT.") },
        { id: id("p"), kind: "not_acceptable", ideal_language: null,
          rules: rules("L'aggiornamento supera il 75% della variazione ISTAT o non ha un limite.") },
      ],
    },
    {
      id: id("t"), name: "Assicurazione dell'immobile",
      positions: [
        { id: id("p"), kind: "starting", ideal_language: null, rules: rules("L'assicurazione dell'immobile è a carico del locatore.") },
        { id: id("p"), kind: "not_acceptable", ideal_language: null, rules: rules("Il conduttore deve assicurare l'intero edificio.") },
      ],
    },
  ],
};
