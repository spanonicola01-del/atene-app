// Contratto di esempio inventato (nessuna persona o società reale) per dati di prova e test.
import { PDFDocument, StandardFonts } from "pdf-lib";

export const SAMPLE_NAME = "Contratto di locazione commerciale (esempio).pdf";

export const SAMPLE_PAGES: string[][] = [
  [
    "CONTRATTO DI LOCAZIONE AD USO COMMERCIALE",
    "Parte locatrice: Esempio Immobiliare S.r.l. (società fittizia).",
    "Parte conduttrice: Bottega di Prova S.n.c. (società fittizia).",
    "",
    "Art. 1 - Oggetto",
    "La parte locatrice concede in locazione alla parte conduttrice l'unità immobiliare",
    "posta al piano terra, da destinare esclusivamente ad attività di vendita al dettaglio.",
    "",
    "Art. 2 - Durata",
    "La locazione ha durata di sei anni, con rinnovo tacito per ulteriori sei anni",
    "in mancanza di disdetta comunicata nei termini di legge.",
    "",
    "Art. 3 - Canone",
    "Il canone annuo è stabilito in euro 18.000, da corrispondere in rate mensili anticipate",
    "entro il giorno cinque di ogni mese. Il canone è aggiornato annualmente nella misura",
    "del 75 per cento della variazione dell'indice dei prezzi al consumo.",
  ],
  [
    "Art. 4 - Recesso",
    "La parte conduttrice può recedere in qualsiasi momento dal contratto per gravi motivi,",
    "con preavviso di almeno sei mesi da comunicare mediante raccomandata o posta certificata.",
    "La parte locatrice può recedere dal contratto con preavviso di trenta giorni.",
    "",
    "Art. 5 - Deposito cauzionale",
    "A garanzia degli obblighi assunti la parte conduttrice versa un deposito cauzionale",
    "pari a tre mensilità del canone, produttivo di interessi legali.",
    "",
    "Art. 6 - Manutenzione",
    "Le riparazioni di piccola manutenzione sono a carico della parte conduttrice.",
    "Le riparazioni straordinarie restano a carico della parte locatrice.",
    "",
    "Art. 7 - Divieto di sublocazione",
    "È vietata la sublocazione totale o parziale dell'immobile senza il consenso scritto",
    "della parte locatrice.",
  ],
];

/** PDF di 2 pagine con il testo di esempio. */
export async function buildSamplePdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const lines of SAMPLE_PAGES) {
    const page = pdf.addPage([595, 842]); // A4
    let y = 790;
    for (const line of lines) {
      if (line) page.drawText(line, { x: 56, y, size: 10.5, font });
      y -= line ? 16 : 10;
    }
  }
  return Buffer.from(await pdf.save());
}
