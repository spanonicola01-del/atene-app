# Registro di costruzione

Una riga per schermata: ID, data, stato, cosa manca, cosa è stato più difficile del previsto.

| ID | data | stato | cosa manca | più difficile del previsto |
| --- | --- | --- | --- | --- |
| shell | 2026-11-29 | fatto | — | il preset Tailwind sostituiva la scala delle misure (`h-10` = 64 px); ora resta quella standard a passi di 4 px |
| S02 Chat | 2026-11-29 | parziale | risposta estrattiva senza AI (manca la chiave API); niente streaming, allegati per messaggio, modalità, ricerca su fonti pubbliche, storico chat | la frase da citare: "Art." e "Cass." non sono fine frase; un titolo da solo non va citato |
| S05 File di progetto | 2026-11-29 | parziale | pagina e non pannello laterale; solo PDF e TXT; niente cartelle, ricerca, download | — |
| S06 Visualizzatore | 2026-11-29 | parziale | vista testo per pagina, non l'impaginazione del PDF (pdf.js) | gli offset dei passaggi dovevano puntare al testo senza spazi ai bordi |
| S08 Elenco citazioni | 2026-11-29 | fatto | "Mostra nella risposta", "Copia citazione", raggruppamento per fonte | sotto 1024 px il pannello laterale spariva: ora è a tutto schermo |
| S04 Home | 2026-11-29 | parziale | creazione, filtri, stella, archivio | — |
| S01 Accesso | 2026-11-29 | segnaposto | tutto: arriva con Supabase Auth | — |
| S09, S13, S17, S18, S19 | 2026-11-29 | segnaposto | schermate che dicono cosa arriverà e in quale tappa | — |
| /design | 2026-11-29 | fatto | Dialog, Tabs, HoverCard isolati nella pagina | i pulsanti a sola icona perdevano la larghezza per un conflitto di classi di padding |

## Verifiche della fetta verticale (2026-11-29)

- Test unitari: 22 in `packages/shared` (rischio della Review, passaggi, ricerca, frasi) e 7 in `apps/web` (PDF generato → elaborazione → risposta → offset dell'evidenziazione).
- Build di produzione Next.js 16: ok. Controllo tipi: ok. `npm audit` sulle dipendenze di produzione: 0 vulnerabilità.
- Percorso nel browser (Playwright, server di produzione, 1440×900 e 390×844): atterraggio, upload dal pulsante, stato "Pronto" senza ricaricare, domanda con Enter, citazione numerata, anteprima al passaggio del mouse, pannello fonti, apertura del documento con il passaggio esatto evidenziato e visibile, menu a cassetto su telefono, fonti a tutto schermo su telefono, avviso di risposta non fondata. Nessun errore in console, nessuna risposta 5xx, nessuno scroll orizzontale.
- Non verificati ancora: percorso completo solo da tastiera, scansione di accessibilità automatica (axe), screen reader. Sono nella fase Test.

Screenshot in `replica/clone-screens/`. Nessuno screenshot dell'originale: il confronto visivo della fase Diff non sarà possibile senza riferimenti.
