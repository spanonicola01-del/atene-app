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
| S09 Review | 2026-11-29 | fatto | filtri per stato e autore nello storico (l'autore arriva con il login) | — |
| S10 Editor playbook | 2026-11-29 | parziale | chat a fianco per costruire il playbook, "migliora regola", Auto Mode, area e tag | messaggi d'errore che dicano dove correggere ("Tema 2 · Posizione di partenza · regola 1"), non solo cosa |
| S11 Scelta documenti | 2026-11-29 | fatto | — | — |
| S12 Esito review | 2026-11-29 | parziale | giudizio delle regole (serve l'AI: in prova ogni regola è "non verificabile", mai un esito inventato); export Word | dire "non trovato" senza AI: la ricerca per parole agganciava parole generiche ("immobile", "carico"); ora serve coprire metà del peso del nome del tema. E "aggiornamento"/"aggiornato" erano radici diverse: aggiunto un riduttore italiano dei suffissi |
| S13 Stesura | 2026-11-29 | parziale | modelli e temi dello studio | — |
| S14 Editor | 2026-11-29 | parziale | modifica mirata con l'AI (serve la chiave), modalità suggerimento, commenti, numerazione legale, tabelle, stampa | il salvataggio automatico registrato al primo render non vedeva mai il blocco acquisito: ora passa da un riferimento aggiornato. Su telefono il pannello partiva aperto e copriva la pagina |
| S15 Cronologia | 2026-11-29 | fatto | — | la scheda Chat nascosta occupava metà pannello (la classe `grid` vince su `hidden`): le versioni vecchie sembravano sparite |
| S07 Fonti | 2026-11-29 | parziale | Normattiva, Gazzetta Ufficiale, EUR-Lex, Cassazione (Italgiure non raggiungibile), massime della Corte, giurisdizioni estere | `node:sqlite` non risolto dal bundler (risolto con getBuiltinModule); file della Corte in Windows-1252 ("gi�"); pannello che sforava di 34 px su telefono; errori dell'indice nascosti dai catch, ora scritti nel log |
| /design | 2026-11-29 | fatto | Dialog, Tabs, HoverCard isolati nella pagina | i pulsanti a sola icona perdevano la larghezza per un conflitto di classi di padding |

## Verifiche della fetta verticale (2026-11-29)

- Test unitari: 22 in `packages/shared` (rischio della Review, passaggi, ricerca, frasi) e 7 in `apps/web` (PDF generato → elaborazione → risposta → offset dell'evidenziazione).
- Build di produzione Next.js 16: ok. Controllo tipi: ok. `npm audit` sulle dipendenze di produzione: 0 vulnerabilità.
- Percorso nel browser (Playwright, server di produzione, 1440×900 e 390×844): atterraggio, upload dal pulsante, stato "Pronto" senza ricaricare, domanda con Enter, citazione numerata, anteprima al passaggio del mouse, pannello fonti, apertura del documento con il passaggio esatto evidenziato e visibile, menu a cassetto su telefono, fonti a tutto schermo su telefono, avviso di risposta non fondata. Nessun errore in console, nessuna risposta 5xx, nessuno scroll orizzontale.
- Non verificati ancora: percorso completo solo da tastiera, scansione di accessibilità automatica (axe), screen reader. Sono nella fase Test.

Screenshot in `replica/clone-screens/`. Nessuno screenshot dell'originale: il confronto visivo della fase Diff non sarà possibile senza riferimenti.

## Verifiche della Review (2026-11-29)

- Test unitari: 24 in `packages/shared`, 18 in `apps/web` (validazione del playbook, motore con un giudice di prova dagli esiti noti, rischio, citazioni con offset esatti, tema assente, snapshot del playbook, conflitto di salvataggio).
- Percorso nel browser (server di produzione): avvio bloccato senza documenti, review avviata e completata senza ricaricare, 4 temi con "Non trovato" solo per quello assente dal contratto, citazione che apre il passaggio giusto, errori del modulo con la loro posizione, salvataggio, conflitto tra due schede senza sovrascrittura, "Indietro" alla Review della pratica, finestra e esito leggibili a 390 px, Esc chiude la finestra. Nessun errore in console oltre al 409 provocato apposta.

## Verifiche della Stesura (2026-11-29)

- Test unitari: 24 in `packages/shared`, 31 in `apps/web` (HTML ripulito da script e attributi, andata e ritorno Word, file Word citabile, versioni, blocco tra due sessioni, conflitto, salvataggio automatico senza modifiche, ripristino senza perdite, conservazione delle versioni, pubblicazione letta dalla chat, nome automatico).
- Percorso nel browser: bozza vuota, titolo e grassetto dalla barra, Ctrl+S, nome automatico, salvataggio automatico dopo 30 s (orologio simulato), pubblica, seconda scheda in sola lettura, ripristino avanti e indietro, cronologia completa, download .docx, la chat cita la bozza pubblicata, apertura di un file Word con titolo, grassetto ed elenco, editor su telefono. Rilanciate anche le prove di chat e Review: nessuna regressione.

## Verifiche delle fonti pubbliche (2026-11-29)

- Test unitari: 24 in `packages/shared`, 45 in `apps/web` (lettori di Corte, OpenGA e CONI su campioni del formato ufficiale, Windows-1252, indice con ricerca per radice e filtro per corte, nessun doppione, sintassi di ricerca nella domanda innocua, risposta combinata con numerazione e dichiarazione dei dati di riepilogo).
- Dati veri importati: 1.137 pronunce, 53.791 provvedimenti amministrativi, 262 decisioni CONI. Nessun carattere rovinato dopo la correzione della codifica.
- Browser: conteggi nel pannello, link FIGC, citazione della Corte che apre la scheda ufficiale (es. sent. 128/2024 su licenziamento e reintegrazione), anteprima dal testo integrale, TAR dichiarato come riepilogo, scelta ricordata, pannello dentro lo schermo a 390 px. Regressione di chat, Review e Stesura: passate. La prova della Review è fallita una volta su quattro (attesa scaduta subito dopo il riavvio del server): da tenere d'occhio.

## Normativa, massime e AI (2026-11-29)

- Normattiva e EUR-Lex dal vivo: art. 27 l. 392/1978, art. 1571 c.c., art. 183 c.p.c., art. 640 c.p., art. 103 d.l. 18/2020 con testo vigente e data di vigenza; GDPR e d.lgs. 196/2003 per titolo. Corretti lungo la strada: "l." dentro "d.l." scambiato per una legge; codici civile, di procedura e penale con allegati diversi nell'URN (404 sul primo tentativo); lettere accentate come entità HTML ("&ograve;"); ricerca UE vuota con tre parole.
- Massime: 3.244 per 1.078 pronunce; l'archivio "2001_2015" contiene anche gli anni successivi. Le massime lunghe ora si citano dall'inizio: tagliate in mezzo partivano a metà frase.
- AI: modulo Claude scritto e tipizzato contro l'SDK; non provato con l'API vera per mancanza della chiave.
- Test: 24 in `packages/shared`, 64 in `apps/web`. Browser: normativa, fonti, chat, Review e Stesura passate.
