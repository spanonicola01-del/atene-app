# Recon map: Libra (web app)

Perimetro: tre funzioni in versione ridotta — **Ricerca con fonti** (chat con citazioni), **Revisione contratti** (Review contro Playbook), **Stesura** (editor di documenti .docx con l'AI a fianco). Organizzate in Progetti (una pratica = un progetto).
Per: avvocati e piccoli studi italiani che vogliono un assistente AI con fonti pubbliche italiane ed europee.
Data: 2026-11-29

Metodo: solo fonti pubbliche (documentazione ufficiale e sito). Nessun account usato, nessuno screenshot raccolto: `replica/screens/` è vuota. Gli stati delle schermate sono ricavati dalla documentazione, non osservati.

## Fonti

| # | fonte | URL | note |
| --- | --- | --- | --- |
| 1 | indice documentazione | https://docs.libratech.ai/llms.txt | 83 pagine, elenco completo delle funzioni |
| 2 | organizzazione app | https://docs.libratech.ai/en/getting-started/how-libra-is-organised.md | zona globale / zona progetto, sidebar |
| 3 | Review | https://docs.libratech.ai/en/features/review/basics.md | esiti, badge di rischio, citazioni |
| 4 | Playbook | https://docs.libratech.ai/en/features/review/templates.md | Topic → Position → Rule, ideal language |
| 5 | Research mode | https://docs.libratech.ai/en/features/chat/research-mode.md | giurisdizioni, fonti, avvisi "non fondato" |
| 6 | Citazioni | https://docs.libratech.ai/en/features/chat/citations.md | pill numerate, Citation list, versioni archiviate |
| 7 | Chat | https://docs.libratech.ai/en/features/chat/basics.md | composer, @-mention, modalità, export |
| 8 | Drafting | https://docs.libratech.ai/en/features/drafting/basics.md | pagina Drafting, aperture dell'Editor |
| 9 | Editor | https://docs.libratech.ai/en/features/drafting/editor.md | modifiche mirate, versioni, pubblica |
| 10 | prezzi | https://libratech.ai/pricing | Starter 900 €, Professional 2.000 €, Team 2.400 € per utente/anno (letto 2026-11-29) |
| 11 | sito marketing | https://libratech.ai/it/ | posizionamento, integrazioni, sicurezza |

Da leggere più avanti se servono: Discovery, Assistants, Workflows, Databases, Collaboration, Templates & themes, Settings, FAQ, Changelog (tutte nell'indice #1).

## Core loop

Apro la pratica, carico i documenti, faccio domande e ottengo risposte con citazioni verificabili; controllo un contratto contro le regole dello studio; riscrivo i punti deboli nell'editor.

## Schermate

| ID | schermata | route / come ci si arriva | scopo | componenti chiave | stati (da doc) |
| --- | --- | --- | --- | --- | --- |
| S01 | Accesso / registrazione | /auth | entrare, prova gratuita | form, OAuth | vuoto, errore |
| S02 | Chat | atterraggio dopo il login, chat vuota nel progetto attivo | domande, allegati, strumenti | Composer, MessageBubble, ReasoningTray, CitationPill, SourcesPill, NextSteps | vuoto, in elaborazione, risposta, errore file, chat temporanea |
| S03 | Pannello Progetti | clic sul nome del progetto in sidebar (sidesheet) | cambiare progetto | SearchInput, FilterChips, ProjectCard | lista, vuoto, sola lettura |
| S04 | Home | sidebar → Home | tutti i progetti | ProjectCard, filtri, stella, archivia | vuoto, pieno |
| S05 | File di progetto | toggle in sidebar (pannello laterale) | file della pratica | FolderTree, FileRow, cartelle di sistema (Review, Chat uploads, Bozze) | vuoto, in elaborazione, pieno |
| S06 | Visualizzatore documento | clic su citazione di un documento | leggere il passaggio citato | DocViewer, Highlight | caricamento, passaggio evidenziato |
| S07 | Pannello Ricerca | chevron su "Research" nel composer | scegliere giurisdizioni e fonti | JurisdictionSelect, SourceToggle | nessuna fonte, fonti attive |
| S08 | Elenco citazioni | pill "03 sources" sotto la risposta | verificare le fonti | CitationCard (usate / anche rilevanti), Group by source | normale, versione archiviata |
| S09 | Pagina Review | sidebar progetto → Review | playbook e storico esecuzioni | Tabs (Miei/Condivisi/Libra), PlaybookCard, RunsTable | vuoto, pieno, upgrade richiesto |
| S10 | Editor Playbook | Templates → Reviews → Crea, o modale "New Playbook" | definire Topic/Position/Rule | TopicBlock, PositionBlock, RuleInput, IdealLanguage, ChatPanel | nuovo, modifica, conflitto con chat |
| S11 | Selezione documenti | "Run" su un playbook | scegliere i file da revisionare | FilePicker multi-selezione | vuoto, selezione |
| S12 | Risultato Review | apertura di un'esecuzione | esito per Topic | RiskBadge, Reasoning, PositionMatch, RuleOutcome, CitationPill, Export | in corso, completato, non trovato, non verificabile |
| S13 | Pagina Drafting | sidebar progetto → Drafting | modelli e bozze | TemplateStrip, DraftCard, filtri stato | vuoto, pieno |
| S14 | Editor documento | Edit su un .docx / nuova bozza | scrivere e formattare con l'AI | TitleBar, Toolbar, Page, RightPanel (Chat/Commenti/Fonti), BottomBar | salvato, salvataggio, modifiche non salvate, modalità Suggerimento |
| S15 | Cronologia versioni | "History" nell'editor | ripristinare | VersionRow (vedi, ripristina, scarica, fissa) | lista |
| S16 | Dialog Export | Export sotto una risposta / chat | esportare Word o PDF | template, tema, footnote, anteprima | anteprima |
| S17 | Libreria Templates | sidebar → Templates | playbook e modelli riutilizzabili | Tabs, filtri area/tag, stella, condividi | vuoto, pieno |
| S18 | Impostazioni | menu profilo | profilo, stile di scrittura, chat, integrazioni | Tabs, Toggle | — |
| S19 | Ricerca globale | Cmd+K | trovare chat, documenti, review | CommandPalette, filtri tipo/luogo | vuoto, risultati |
| S20 | Condivisione | Share su progetto / chat / bozza | dare accesso | PersonSearch, PermissionSelect | lista accessi |

## Flussi

```
F01 Fare una domanda con fonti verificabili
    S01 -> S02 -> S07 -> S02 -> S08 -> S06
    happy path clic: 5 (attiva Research, scegli fonte, invia, apri citazione, apri fonte)
    edge: nessuna fonte attiva (avviso "risposta non fondata"), fonte senza risultati,
          norma abrogata (citazione "versione archiviata"), file allegato ancora in elaborazione,
          risposta lunga che continua in background (notifica)

F02 Creare un Playbook
    S17 -> S10
    happy path clic: ~8 (crea, nome, aggiungi topic, scrivi regole posizione di partenza e non accettabile, salva)
    edge: topic senza regole, posizione di fallback aggiunta e rimossa, "Improve with AI" su una regola,
          playbook creato dalla chat mentre l'utente sta modificando (dialog di conflitto),
          topic in Auto Mode (domanda + fonti al posto delle regole)

F03 Revisionare un contratto
    S09 -> S11 -> S12 -> S06
    happy path clic: 4 (Run, scegli file, Start Review, apri citazione)
    edge: più file insieme (un solo esito), documento senza la clausola ("Not found"),
          regola non giudicabile ("Not verifiable"), lettura invertita su posizione non accettabile
          ("Detected"), export in Word

F04 Revisione dalla chat
    S02 -> (scelta playbook in linea) -> risultato nella chat -> S12
    happy path clic: 3
    edge: nessun playbook adatto, chat temporanea (review non consentita)

F05 Riscrivere una clausola nell'editor
    S13 -> S14 -> (seleziona testo, chiedi in chat) -> S14 -> S15
    happy path clic: 5 (apri bozza, seleziona, invia richiesta, accetta, pubblica)
    edge: modalità Suggerimento (redline da accettare/rifiutare), Revert all, salvataggio automatico dopo 30 s,
          apertura di un altro documento con modifiche non salvate, .docx con sezioni multiple

F06 Esportare una risposta
    S02 -> S16
    happy path clic: 3
    edge: con/senza note a piè di pagina, intera chat vs singolo messaggio, PDF

F07 Creare una pratica e caricare i documenti
    S03 -> (nuovo progetto) -> S05
    happy path clic: 4
    edge: formato non supportato, file pesante, elaborazione fallita

F08 Condividere con un collega
    S20
    happy path clic: 3
    edge: collega senza accesso al progetto (proposta di accesso in sola lettura), revoca
```

## Componenti

| componente | varianti | stati | usato in |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost, danger, icon | default, hover, focus, disabled, loading | tutte |
| Sidebar | zona globale, zona progetto | espansa, compressa, notifica non letta | tutte |
| Composer | normale, con badge di creazione, con quote chip | vuoto, testo, file in errore, invio | S02, S14 |
| CitationPill | documento, database, web, review | default, hover card, archiviata, non verificata (web) | S02, S12, S14 |
| CitationCard | web/database, documento, review | usata, anche rilevante, raggruppata | S08, S14 |
| ReasoningTray | — | in analisi, concluso, espanso | S02 |
| RiskBadge | nessun rischio, medio, alto, non verificabile, non trovato, in attesa | — | S12, S08 |
| RuleOutcome | Met/Not met, Detected/Not detected, Not verifiable, Pending | — | S12 |
| ProjectCard | — | attivo, sola lettura, condiviso | S03, S04 |
| FilePicker | singola, multipla | vuoto, in elaborazione | S11, S02 |
| Modal / Sidesheet | — | aperto, conferma | S03, S10, S16, S20 |
| Toast + centro notifiche | — | non letto | tutte |
| DocEditor | modifica, suggerimento | salvato, salvataggio, non salvato | S14 |
| VersionRow | corrente, numerata, prima delle modifiche AI, punto di partenza, fissata | hover | S15 |

## Modello dati dedotto

```
Team (studio)      id, nome, piano
                   evidenza: team management, pricing (#10) — confidenza: alta
User               id, email, nome, stile di scrittura, preferenze chat
                   evidenza: settings (#7) — alta
Membership         user, team, ruolo — evidenza: team management — media
Project            id, team, nome, area di pratica, tag, archiviato
                   evidenza: #2 — alta
Share              risorsa (progetto/chat/bozza/playbook), destinatario (utente o gruppo), livello (view/edit/full)
                   evidenza: #7, sharing-and-access — alta
Folder             id, progetto, parent, tipo (utente | sistema: reviews, chat uploads, drafts) — alta
Document           id, progetto, cartella, nome, formato, stato (processing|ready|failed), pagine, testo estratto — alta
DocumentChunk      documento, pagina, offset, testo, embedding — ipotesi (serve per citazioni con passaggio)
Chat               id, progetto, titolo, proprietario, temporanea, preferito, archiviata — alta
Message            id, chat, ruolo, testo, modalità (standard|deep|fast), passi di ragionamento — alta
Citation           messaggio, numero, tipo fonte, riferimento (chunk | url | rule result), passaggio citato,
                   archiviata + date di vigenza — alta
ResearchPreference utente, giurisdizioni[], fonti attive[] — alta (persistente tra chat)
Playbook           id, team, proprietario, nome, descrizione, area, tag, lingua — alta
Topic              playbook, ordine, nome, modalità (rules|auto), domanda auto, fonti auto — alta
Position           topic, tipo (starting|fallback|not_acceptable), ordine, ideal_language (no su not_acceptable) — alta
Rule               position, ordine, testo — alta
ReviewRun          id, progetto, playbook (snapshot), autore, stato (pending|running|done|failed) — alta
ReviewRunDocument  run, documento — alta (più file = un esito)
TopicResult        run, topic, rischio, motivazione — alta
RuleResult         run, rule, esito, motivazione, citazioni — alta
Draft              documento .docx, progetto, template, stato pubblicazione — alta
DraftVersion       draft, numero, etichetta, fissata, pubblicata, file — alta (max 20 + fissate)
Comment            draft, autore, ancoraggio, testo, risolto — media
DraftingTemplate   team, nome, file, tema — media
Star               utente, risorsa — alta
```

Relazioni: Team 1-n Project; Project 1-n Folder, Document, Chat, ReviewRun, Draft; Chat 1-n Message 1-n Citation; Playbook 1-n Topic 1-n Position 1-n Rule; ReviewRun n-n Document; ReviewRun 1-n TopicResult, RuleResult; Draft 1-n DraftVersion.

## Matrice funzioni

Vedi `features.csv`. Must: 31 (di cui 6 aggiunte, non presenti nell'originale: fonti pubbliche italiane, Cassazione, giustizia amministrativa, Corte costituzionale, app mobile), should: 21 (4 aggiunte), could: 15, skip: 8. Parità di partenza: 0/100 (`parity.py`, 57 righe conteggiate).

## Fuori perimetro (non si può o non si deve copiare)

- **Banche dati Wolters Kluwer** (One LEGALE, One FISCALE, One LAVORO e le versioni estere): contenuto su licenza. Al loro posto: fonti pubbliche (Normattiva, Gazzetta Ufficiale, EUR-Lex); l'accesso programmatico va verificato fonte per fonte.
- **Integrazioni di contenuto estere** (Germania, Svizzera, Paesi Bassi, ecc.): accordi con editori.
- **Kleos**: gestionale di Wolters Kluwer, integrazione partner.
- **Modelli e playbook "Libra"** già pronti: contenuto loro; i nostri si scrivono da zero.
- **Mascotte, marchio, testi, video**: mai.
- **Certificazioni (ISO 27001)**: si ottengono, non si copiano.

## Dimensione

Schermate 20, flussi 8, entità 23.
Parti difficili:
1. **Editor .docx fedele** (numerazione legale, revisioni, commenti, sezioni, salvataggio che non altera il resto del file) — la più costosa.
2. **Citazioni ancorate al passaggio** (estrazione testo con posizione di pagina, chunking, evidenziazione nel viewer, niente citazioni inventate).
3. **Motore di Review affidabile** (valutazione regola per regola con LLM, esiti "non verificabile/non trovato", coerenza tra esecuzioni).
4. **Fonti pubbliche italiane** (accesso a Normattiva/EUR-Lex, vigenza nel tempo per le versioni archiviate).
5. **Pipeline documenti** (PDF scansionati con OCR, elaborazione asincrona, stato "in elaborazione").

Taglia: **L** (un trimestre). L'editor da solo può valere M: per la v1 conviene un editor più semplice (o una libreria .docx esistente) e lasciare revisioni e commenti a dopo.
