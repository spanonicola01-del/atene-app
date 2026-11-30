# Architettura: Macalegge (rifacimento delle funzioni base di Libra)

**Uso:** interno, per un solo studio. Si entra solo su invito con un link via email. Niente registrazione pubblica, prova gratuita o pagamenti.

Nome scelto dallo studio il 2026-11-29: **Macalegge**. Il nome dell'originale non compare mai nell'app.

## Stack

| strato | scelta | perché |
| --- | --- | --- |
| web | Next.js 16 (App Router) + TypeScript + Tailwind 3 + componenti Radix | un solo codice per pagine e API; componenti accessibili già pronti; la 16 perché la 15.5 portava una versione di PostCSS con una vulnerabilità alta |
| database | Postgres su Supabase, regione UE (Francoforte), con `pgvector` | un solo database per dati, ricerca testuale (`italian`) e vettoriale; GDPR |
| auth | Supabase Auth, **solo link via email** (niente password), registrazione pubblica disattivata: si entra su invito | cookie http-only, RLS legata a `auth.uid()`; un amministratore invita i colleghi |
| file | Supabase Storage, bucket privato `documents`, URL firmati a scadenza breve | stessi permessi del database |
| AI | API Claude, `claude-opus-5-5` (configurabile con `MACALEGGE_MODEL`), SDK `@anthropic-ai/sdk`, ripiego lato server sui rifiuti (`fallbacks: "default"`) | ogni fonte è un documento con citazioni attive: la citazione indica la fonte di Macalegge, mai un testo non fornito |
| embedding | Voyage `voyage-law-2` (1024 dimensioni) | addestrato su testi giuridici; usato solo per recuperare i passaggi |
| ricerca su fonti pubbliche | strumenti `web_search` + `web_fetch` dell'API Claude con `allowed_domains` (normattiva.it, gazzettaufficiale.it, eur-lex.europa.eu, curia.europa.eu, italgiure.giustizia.it, giustizia-amministrativa.it, cortecostituzionale.it, coni.it, figc.it) | nessuno scraping nostro; fonti ufficiali; per EUR-Lex anche l'endpoint SPARQL pubblico di Cellar |
| giurisprudenza | indice proprio `case_decisions`: TAR e Consiglio di Stato da OpenGA (API CKAN, CC BY 4.0); Cassazione da SentenzeWeb, decisione per decisione | vedi la sezione "Giurisprudenza" |
| job | Inngest | passi con retry, concorrenza per team, log dei fallimenti; risposte che continuano senza browser |
| tempo reale | Supabase Realtime (canale per messaggio / review) | lo streaming arriva anche se l'utente cambia pagina e torna |
| editor | TipTap (ProseMirror) + import `.docx` con `mammoth`, export con `docx` | v1 con formattazione base; revisioni e commenti in v2 (vedi sotto) |
| estrazione PDF | `unpdf` (pdf.js) per testo con pagina; PDF scansionati: lettura PDF nativa di Claude come OCR | pagina e offset servono per evidenziare il passaggio citato |
| email | Resend dal dominio dell'utente | conferme, inviti, "review completata" |
| hosting | Vercel, regione `fra1` | anteprime per ogni PR; vicino al database |
| mobile | Expo (React Native) + TypeScript + Expo Router, build con EAS | una sola app per Android e iOS; stesso linguaggio e stessi tipi del web |
| notifiche push | Expo Push (FCM su Android, APNs su iOS) | "risposta pronta", "review completata", "documento condiviso" |
| errori | Sentry (web e mobile) | |

Niente microservizi: un monorepo con due app (web e mobile) che parlano con le stesse API, un database, una coda di job.

```
apps/web       Next.js: pagine + tutte le API + job Inngest
apps/mobile    Expo: chiama le API di apps/web, mai il database con la service role
packages/shared  schemi Zod, tipi del database generati, calcolo del rischio Review, testi
```

## Giurisprudenza: Cassazione, TAR, Consiglio di Stato, Corte costituzionale, giustizia sportiva

Fonti verificate il 2026-11-29:

| fonte | cosa c'è | come si accede | licenza / termini |
| --- | --- | --- | --- |
| OpenGA (openga.giustizia-amministrativa.it) | per ogni TAR, il Consiglio di Stato e il CGARS: numero, sede, sezione, data, tipo udienza, esito, **oggetto del ricorso**. Dal 2017, aggiornamento mensile. **Niente testo integrale.** | API CKAN ufficiale (`datastore_search`), CSV e JSON | CC BY 4.0: si usa citando "Giustizia amministrativa – OpenGA" |
| Portale giustizia-amministrativa.it | testo integrale dei provvedimenti | pagina della singola decisione | **da verificare**: termini per la lettura automatica |
| SentenzeWeb (Corte di Cassazione) | testo integrale delle sentenze civili e penali degli ultimi 5 anni | gratuito, senza registrazione; nessuna API ufficiale | **da verificare**: termini per la lettura automatica |
| Corte costituzionale (dati.cortecostituzionale.it) | **testo integrale** di tutte le pronunce dal 1956 (circa 18–20.000) e archivio delle massime | download ufficiale in XML, CSV, JSON | CC BY-SA 3.0: citare la fonte; i dati modificati che ridistribuiamo vanno con la stessa licenza |
| CONI – Collegio di Garanzia dello Sport (coni.it) | testo integrale delle decisioni in PDF, una pagina d'elenco per anno con data, numero e R.G. (83 decisioni al 26 ottobre 2026) | pagine ufficiali, nessuna API | **da verificare**: note legali di coni.it per la lettura automatica |
| FIGC – Corte Federale d'Appello, Tribunale Federale Nazionale (figc.it) | decisioni in PDF e Comunicati Ufficiali | pagine ufficiali per organo; l'indirizzo "RSS" pubblicato restituisce una pagina web, non un feed (verificato il 2026-11-29) | **da verificare**: note legali di figc.it |
| Altre federazioni sportive | decisioni e comunicati sui rispettivi siti | una configurazione per federazione (URL dell'elenco e regola di lettura) | da verificare federazione per federazione |
| Codici di giustizia sportiva (CONI e federazioni) | testi normativi | pagine e PDF ufficiali | come sopra |
| ItalgiureWeb completo (massime, archivio storico) | massime ufficiali e archivio | in abbonamento | **fuori perimetro**: contenuto a pagamento |

Come funziona:
1. **Indice TAR/CdS:** il job `caselaw.sync` scarica ogni mese i dataset OpenGA e aggiorna `case_decisions` (il dataset 2026 delle sentenze del TAR Toscana ha 2.226 righe al 29 novembre; il totale di tutte le sedi va misurato al primo import). Oggetto ed esito vanno nella ricerca testuale e vettoriale.
2. **In chat:** con la fonte "Giurisprudenza amministrativa" attiva, l'AI cerca prima nell'indice (es. "annullamento aggiudicazione appalto TAR Lombardia 2025"), poi legge **solo le 3–5 decisioni scelte**, una alla volta, dalla pagina ufficiale con `web_fetch`. Il testo letto si salva in `full_text` per non rileggerlo.
3. **Cassazione:** nessun indice scaricato in blocco. L'AI cerca con `web_search` limitato a `italgiure.giustizia.it` e legge le singole sentenze trovate. Se l'utente cita un numero ("Cass. civ. n. 12345/2024"), si cerca quella sentenza.
4. **Corte costituzionale:** il job `caselaw.sync` importa tutto l'archivio (pronunce e massime) e poi gli aggiornamenti; testo integrale già in `full_text`, massime in `case_headnotes`. È l'unica fonte di giurisprudenza ricercabile per intero nel nostro database, senza letture verso siti esterni.
5. **Giustizia sportiva:** il job `sportlaw.sync` legge una volta a settimana la pagina d'elenco dell'anno del Collegio di Garanzia e le pagine degli organi FIGC; aggiunge a `case_decisions` solo le decisioni nuove (data, numero, R.G., organo, link al PDF). Il testo integrale si scarica solo quando una decisione è pertinente a una domanda, poi resta in cache. Le cause contro i provvedimenti sportivi davanti al TAR Lazio (legge 280/2003) sono già nell'indice OpenGA. Siti privati che raccolgono decisioni sportive: esclusi, non sono fonti ufficiali.
6. **Citazione:** pill "Cassazione civile, Sez. Lavoro, n. …/2025", "TAR Toscana, Sez. III, n. …/2026" "Corte cost., sent. n. …/2025" o "Coll. Garanzia Sport, dec. n. …/2026", con il passaggio citato e il link alla pagina ufficiale. Se il testo non è stato letto, la citazione mostra solo i dati OpenGA e dice "testo integrale non letto".
7. **Limiti di cortesia:** al massimo 5 decisioni lette per risposta, una richiesta alla volta verso ciascun sito, cache di 30 giorni. Mai download in blocco dei testi.

Prima di attivarle in produzione: chiedere conferma scritta (o leggere le note legali) a Cassazione/CED e Giustizia amministrativa sull'uso automatico del testo integrale. Se non è consentito, la fonte resta in modalità "solo link": l'AI indica le decisioni pertinenti dall'indice e l'avvocato le apre lui.

Le decisioni pubblicate sono già anonimizzate dove la legge lo richiede (art. 52 del Codice privacy): l'app non tenta mai di risalire ai nomi oscurati.

## App mobile

Il telefono serve per lavorare fuori dallo studio: chiedere, leggere, controllare. L'editor dei documenti resta sul web (su uno schermo piccolo non regge un contratto).

| schermata mobile | dal web | cosa fa sul telefono |
| --- | --- | --- |
| M01 Accesso | S01 | link via email (stesso flusso del web); senza login social non serve "Accedi con Apple" |
| M02 Progetti | S03/S04 | elenco pratiche, cerca, stella, cambia progetto attivo |
| M03 Chat | S02 | domanda con allegati, Ricerca on/off e fonti, risposta in streaming, citazioni |
| M04 Fonte citata | S06/S08 | elenco citazioni; apre il passaggio evidenziato (PDF) o la fonte pubblica |
| M05 Carica documento | S05 | da file, da foto o **scansione con la fotocamera** (più pagine → un PDF) |
| M06 Review | S09/S12 | avvia una review con un playbook esistente; legge l'esito per Topic con badge e citazioni |
| M07 Notifiche | — | elenco + apertura diretta della chat o della review |
| M08 Impostazioni | S18 | profilo, preferenze di ricerca, uscita, eliminazione account |

Fuori dal mobile in v1: editor documenti e playbook (solo lettura), export, condivisione, ricerca globale.

Regole tecniche:
- **Login:** Supabase Auth nel client mobile, sessione in `expo-secure-store`; ogni chiamata alle API manda `Authorization: Bearer <jwt>`. Le route API accettano cookie (web) o bearer (mobile) e creano lo stesso client Supabase con RLS.
- **Streaming:** come sul web, Supabase Realtime sul canale del messaggio; se l'app va in background la risposta continua nel job e arriva una push.
- **Caricamento:** URL firmato dalla stessa route del web; upload ripreso se cade la rete; limite 50 MB.
- **Offline:** non in v1. Messaggio chiaro "Sei offline" e invio bloccato.
- **Distribuzione solo allo studio, non sugli store pubblici:** iOS come app privata ("custom app" tramite Apple Business Manager) o TestFlight; Android come app privata su Google Play gestito o test interno. Gli account Apple Developer e Google Play li crea lo studio.
- **Pagamenti:** nessuno, l'app è interna.

## Schema

Tabelle: 30 nello schema iniziale; la migrazione 4 (`20261201000004_app_shapes.sql`) le allinea all'app costruita: citazioni delle risposte, esiti delle Review e albero del playbook diventano jsonb (fotografie del momento, validate dall'app), le bozze hanno nome e versioni proprie, il testo per pagina sta in `document_pages`. Accesso: **Row Level Security** su ogni tabella, con due funzioni (`project_level`, `is_team_member`) più due per le chat. Testato in Postgres 16: il secondo utente non vede nulla del primo; una chat condivisa è visibile, il progetto no. Vedi `supabase/migrations/20261130000001_schema.sql` (tabelle) e `supabase/migrations/20261130000002_rls.sql` (regole di accesso).

Scelte che contano:
- `review_runs.playbook_snapshot`: l'esito di una review resta uguale anche se il playbook cambia dopo.
- Vincoli nel database, non nell'interfaccia: una sola posizione di partenza e una sola non accettabile per Topic (indici unici parziali); niente testo ideale sulla posizione non accettabile (check).
- `citations.passage` conserva il testo esatto; `chunk_id` porta a pagina e offset per l'evidenziazione.
- `messages.idempotency_key`: il doppio clic su "invia" non crea due domande.
- Le chat sono private anche dentro un progetto condiviso.
- I risultati di review e le risposte dell'AI li scrive solo il job (service role); il client non può.

## API

Tutte le route sono server-side, validano l'input con Zod e passano dal client Supabase con il JWT dell'utente (RLS attiva). Solo i job usano la service role.

### F01 Domanda con fonti · F06 Export

| metodo path | fa | chi | input | output |
| --- | --- | --- | --- | --- |
| POST /api/chats | crea chat nel progetto | edit sul progetto | project_id | chat |
| POST /api/chats/:id/messages | salva la domanda e accoda la risposta | proprietario chat | testo, allegati[], modalità, research{giurisdizioni, fonti}, idempotency_key | message_id dell'assistente (stato `queued`) |
| POST /api/messages/:id/stop | ferma la generazione | proprietario | — | stato `stopped` |
| POST /api/messages/:id/regenerate | nuova versione dell'ultima risposta | proprietario | — | message_id |
| GET /api/messages/:id/citations | elenco citazioni | chi vede la chat | — | usate[], anche_rilevanti[] |
| PUT /api/research-prefs | salva giurisdizioni e fonti | utente | jurisdictions[], sources[], enabled | prefs |
| POST /api/export | Word o PDF di un messaggio o della chat | chi vede la chat | scope, formato, note sì/no | file firmato |
| PATCH /api/chats/:id | rinomina, archivia, sposta | proprietario | campi | chat |

### F02 Playbook · F03/F04 Review

| metodo path | fa | chi | input | output |
| --- | --- | --- | --- | --- |
| POST /api/playbooks | crea (con un Topic vuoto opzionale) | membro del team | nome, descrizione, area, tag | playbook |
| PUT /api/playbooks/:id | salva l'intero albero Topic → Position → Rule in una transazione | proprietario | albero completo + `updated_at` letto | playbook, oppure 409 se cambiato altrove |
| POST /api/rules/improve | riscrive una regola in forma verificabile | membro | testo | testo proposto (non salvato) |
| POST /api/reviews | avvia una review | edit sul progetto | playbook_id, document_ids[] (tutti `ready`) | run (stato `pending`) |
| GET /api/reviews/:id | esito completo | chi vede il progetto | — | run, topic_results, rule_results, citazioni |
| POST /api/reviews/:id/export | esito in Word | chi vede il progetto | — | file firmato |

### F05 Stesura

| metodo path | fa | chi | input | output |
| --- | --- | --- | --- | --- |
| POST /api/drafts | nuova bozza (vuota, da .docx caricato, da file di progetto, da modello) | edit | origine | draft + versione `starting_point` |
| POST /api/drafts/:id/lock | prende o rinnova il blocco di modifica (2 min) | edit | — | ok, oppure 423 con chi lo tiene |
| PUT /api/drafts/:id | salvataggio (auto dopo 30 s o manuale) | chi tiene il blocco | contenuto ProseMirror, `base_version` | versione nuova, oppure 409 |
| POST /api/drafts/:id/publish | rende la versione visibile a ricerca e chat | edit | numero versione | draft |
| POST /api/drafts/:id/restore | ripristina (salvando prima la corrente) | edit | numero versione | versione nuova |
| POST /api/drafts/:id/edit | modifica mirata dall'AI | edit | testo selezionato + intervallo, richiesta, modalità (modifica/suggerimento) | patch ProseMirror da applicare o rifiutare |
| GET /api/drafts/:id/docx | scarica .docx | chi vede | — | file |

### F07 File · F08 Condivisione · varie

| metodo path | fa | chi | input | output |
| --- | --- | --- | --- | --- |
| POST /api/projects | crea pratica (+ cartelle di sistema) | membro del team | nome, area, tag | progetto |
| POST /api/documents/upload-url | URL firmato per caricare | edit | nome, tipo, dimensione | url, document_id |
| POST /api/documents/:id/complete | segnala upload finito, accoda elaborazione | edit | content_hash | documento `processing` |
| GET /api/documents/:id/view | URL firmato + chunk per l'evidenziazione | chi vede | chunk_id? | url, pagina, offset |
| POST /api/projects/:id/members | condivide il progetto | full | user/email, livello | membro |
| POST /api/chats/:id/shares | condivide la chat (propone accesso al progetto se manca) | proprietario | user, livello, grant_project | share |
| GET /api/search | ricerca globale Cmd+K | utente | q, tipo, progetto | risultati (solo ciò che RLS mostra) |
| DELETE /api/account | elimina l'account e i suoi dati | utente | conferma | 202 (job) |
| POST /api/invitations | invita un collega (email + ruolo); manda il link d'accesso | titolare o amministratore | email, ruolo | invito |
| DELETE /api/invitations/:id | revoca un invito non ancora accettato | titolare o amministratore | — | ok |
| POST /api/devices | registra il token push del telefono | utente | expo_push_token, piattaforma | ok |
| DELETE /api/devices/:token | rimuove il token (uscita) | utente | — | ok |

**Webhook in:** solo Inngest. Niente pagamenti: l'app è per uso interno di un solo studio.
**Webhook out:** nessuno in v1.

**Job (Inngest):**

| job | quando | cosa fa |
| --- | --- | --- |
| `document.process` | upload completato | estrae testo per pagina, OCR se serve, spezza in chunk (~800 token, sovrapposti), embedding, stato `ready`/`failed`; max 3 tentativi |
| `chat.answer` | nuovo messaggio | recupera passaggi (ibrida: full-text `italian` + vettoriale), chiama Claude in streaming con i passaggi come documenti citabili e gli strumenti di ricerca pubblica; scrive delta su Realtime, poi testo, passi e citazioni; notifica se l'utente è uscito |
| `review.run` | review avviata | un passo per Topic (in parallelo, max 4 per team): valuta ogni regola con output strutturato e citazioni; calcola il rischio del Topic in modo deterministico (sotto); notifica a fine run |
| `chat.title` | primo messaggio | titolo breve con Haiku |
| `draft.prune` | ogni notte 03:00 UTC | tiene le ultime 20 versioni + punto di partenza + fissate |
| `account.delete` | richiesta utente | cancella file in Storage, poi le righe (cascade), poi l'utente auth |
| `caselaw.sync` | il 3 di ogni mese, 02:00 UTC | scarica i dataset OpenGA (TAR, Consiglio di Stato, CGARS) e l'open data della Corte costituzionale (pronunce e massime), inserisce o aggiorna `case_decisions` per chiave unica, calcola gli embedding solo delle righe nuove |
| `sportlaw.sync` | ogni lunedì, 03:00 UTC | legge le pagine d'elenco del Collegio di Garanzia (anno corrente) e degli organi FIGC configurati; aggiunge le decisioni nuove; non scarica i PDF |
| `notify.push` | dopo `chat.answer`, `review.run`, condivisione | invia la push ai dispositivi dell'utente; elimina i token che Expo dà come non validi |

**Rischio del Topic, calcolato in codice e non dall'AI** (così due run sullo stesso contratto non danno badge diversi a parità di esiti):
- una regola della posizione non accettabile è `detected` → **alto**
- tutte le regole della posizione di partenza `met` → **nessuno**
- altrimenti tutte le regole di una posizione di fallback `met` → **medio**
- nessun passaggio pertinente in nessun documento → **non trovato**
- regole giudicabili assenti → **non verificabile**
- una posizione di partenza o di ripiego senza regole smentite, ma con regole non verificabili → **non verificabile** (potrebbe reggere: scelta dello studio)
- altrimenti → **alto**

## Le parti che fanno male

- **Citazioni inventate:** l'AI cita solo ciò che le passiamo come documento citabile (API Citations) o ciò che ha restituito lo strumento di ricerca. Una citazione senza `chunk_id` o `url` non si salva (check nel database). Il testo senza citazione si mostra come "conoscenza generale".
- **Accesso alle fonti pubbliche:** va verificato che i termini di normattiva.it e gazzettaufficiale.it consentano la lettura automatica tramite lo strumento di fetch; EUR-Lex ha un servizio ufficiale (Cellar SPARQL, webservice con registrazione). Se una fonte non lo consente, resta solo come link.
- **Vigenza delle norme:** Normattiva espone il testo vigente a una data; salviamo `valid_from`/`valid_to` quando la fonte li dà, altrimenti nessuna etichetta "archiviata" (mai dedotta).
- **Fusi orari:** tutto in UTC nel database; l'interfaccia mostra Europe/Rome; il cambio dell'ora non tocca nulla perché non ci sono appuntamenti.
- **Idempotenza:** chiave sul messaggio; `content_hash` sui documenti; job Inngest con id di evento.
- **Corse:** salvataggio playbook con controllo `updated_at` (409 + dialog "è cambiato altrove"); bozza con blocco a scadenza e `base_version`; review accettata solo su documenti `ready`.
- **Limiti:** file 50 MB, 200 pagine per documento in v1; 20 documenti per review; rate limit su invio messaggi (30/min per utente), upload, login, inviti; tetto di spesa AI per team con avviso.
- **Costi AI:** Review e Ragionamento approfondito sono le voci più care; caching dei prompt sul testo del contratto (stesso documento per tutti i Topic).
- **Ricerca:** ibrida in Postgres, niente servizio esterno; HNSW su `embedding`, GIN su `tsv`.
- **Editor .docx:** l'import con `mammoth` perde parte della formattazione e l'export la ricostruisce. Detto all'utente prima di aprire un file complesso. Revisioni (tracked changes) e commenti fedeli richiedono un editor .docx dedicato: decisione rimandata a v2 (valutare SuperDoc o ONLYOFFICE, attenzione alle licenze AGPL).
- **Multi-tenancy:** ogni riga risale a un team tramite il progetto; RLS testata con un secondo utente.
- **GDPR:** dati e modelli in UE dove possibile; DPA con Anthropic, Voyage, Supabase, Vercel, Resend, Inngest; cancellazione account reale; nessun dato personale nei log; anonimizzazione documenti in v2.
- **Email:** SPF/DKIM/DMARC sul dominio dell'utente prima di invitare colleghi.

## Ordine di costruzione

1. **Fetta verticale (brutta ma completa):** login → progetto di default → caricamento PDF → elaborazione → domanda in chat → risposta in streaming con citazioni al documento → apertura del passaggio evidenziato.
   Schermate S01, S02, S05, S06, S08. Tabelle teams, profiles, team_members, projects, folders, documents, document_chunks, chats, messages, citations. Route chats, messages, documents/*. Job `document.process`, `chat.answer`.
2. **Must-have per area:**
   a. Ricerca pubblica: S07, `research_prefs`, strumenti web limitati ai domini ufficiali, avviso "risposta non fondata". Poi giurisprudenza: `case_decisions`, job `caselaw.sync`, fonti "Cassazione", "Giurisprudenza amministrativa", "Corte costituzionale" e "Giustizia sportiva" nel pannello Ricerca.
   b. Review: S09–S12, tabelle playbook→rules e review_*, route playbooks/reviews, job `review.run`.
   c. Stesura: S13–S15, drafts e draft_versions, editor TipTap, modifica mirata, versioni, download .docx.
   d. Progetti e storico chat: S03, S04, archivia/rinomina, export Word/PDF (S16).
   e. **App mobile v1:** M01–M05 (accesso, progetti, chat con citazioni, carica e scansiona), poi M06–M08. Si appoggia alle stesse API: si parte quando la fetta verticale del web funziona. Build interne con EAS (TestFlight e Play internal testing).
3. **Should-have:** condivisione (S20) e project_members, ricerca globale (S19), modalità suggerimento nell'editor, numerazione legale, versioni archiviate, Review dalla chat, export dell'esito, notifiche.
4. **Could-have:** Auto Mode, playbook costruito dalla chat, migliora regola, temi e modelli di stesura, modalità di ragionamento, chat temporanea, prossimi passi.
5. **Correzioni dalla fase Entrepreneur:** da definire dopo l'analisi delle recensioni.
6. **Inviti e ruoli:** pagina Impostazioni › Studio per invitare, revocare e cambiare ruolo (solo titolare e amministratori).

Riepilogo: Next.js (web) + Expo (Android e iOS) + Supabase (UE) + Claude con citazioni + Inngest su Vercel · 30 tabelle · 33 route · rischi principali: fonti pubbliche italiane, fedeltà .docx, affidabilità della Review.

## Rete dell'ambiente di sviluppo

Ambiente cloud personale "macalegge" (creato il 2026-11-29): rete limitata ai registri dei pacchetti e a openga.giustizia-amministrativa.it, www.giustizia-amministrativa.it, dati.cortecostituzionale.it, www.cortecostituzionale.it, www.coni.it, www.figc.it, www.normattiva.it, www.gazzettaufficiale.it, eur-lex.europa.eu, publications.europa.eu, www.italgiure.giustizia.it. Verificati raggiungibili il 2026-11-29 tutti tranne Italgiure (connessione chiusa durante lo scambio: da riprovare).

## Indice della giurisprudenza nella versione di sviluppo (2026-11-29)

- Senza Postgres, l'indice è un file SQLite (`.data/caselaw.db`) con ricerca FTS5 sulle parole ridotte alla radice italiana. Si carica con `process.getBuiltinModule("node:sqlite")`: il bundler di Next.js non risolve `node:sqlite`. In produzione resta `case_decisions` in Postgres.
- Aggiornamento: `NODE_USE_ENV_PROXY=1 npx tsx scripts/sync-caselaw.ts --sources corte,openga,coni --years 2025,2026` (la variabile serve solo dietro il proxy dell'ambiente cloud). Contenuto al 2026-11-29: Corte costituzionale 2022-2026 (1.137 pronunce), giustizia amministrativa 2026 (53.791 provvedimenti, circa 12 minuti), CONI 2022-2026 (262 decisioni).
- I file della Corte costituzionale sono in Windows-1252, non in UTF-8: la lettura prova UTF-8 in modo rigoroso e poi Windows-1252.
- FIGC: le decisioni sono caricate dal browser tramite un servizio interno del sito, non pubblicato come dato aperto; non lo usiamo. La fonte resta un link alla pagina ufficiale finché non esiste un dato aperto o un feed.
- CONI: dalla pagina ufficiale si leggono data, numero, R.G. e (a volte) le parti; senza il testo dei PDF la ricerca per argomento non trova nulla. Con l'AI: lettura dei soli PDF candidati, su richiesta.

## AI con Claude (2026-11-29)

- Si attiva solo se nell'ambiente c'è `ANTHROPIC_API_KEY`; senza, l'app resta in modalità di prova (nessuna risposta inventata). Codice in `apps/web/lib/ai/`.
- **Chat:** passaggi della pratica, articoli di legge e decisioni diventano documenti con citazioni attive; la risposta viene rimontata con le citazioni di Macalegge numerate in ordine di lettura; il testo citato da Claude viene evidenziato nel documento. Se Claude rifiuta o non risponde, si torna alla risposta di prova e lo si dice nei passi.
- **Review:** un giudizio per regola con output strutturato (`satisfied` / `violated` / `not_verifiable` + passaggi citati); sulla posizione non accettabile "violated" diventa "rilevata". Il rischio del tema resta calcolato dal codice. I passaggi del contratto sono in cache tra le regole dello stesso tema. Una regola non giudicata resta "non verificabile" con il motivo, la Review continua.
- **Editor:** riscrive solo il passaggio selezionato con il resto della bozza come contesto; la modifica è una transazione dell'editor (Ctrl+Z annulla); serve avere la bozza in modifica.
- **Non provato con l'API vera:** la chiave non è disponibile in questo ambiente. Sono testate le parti pure (citazioni -> fonti, numerazione, evidenziazione, esiti del giudice) e i tipi delle richieste contro l'SDK.

## Normativa (2026-11-29)

- **Normattiva:** API Open Data (`api.normattiva.it/t/normattiva.api/bff-opendata/v1/api/v1`, CC BY 4.0 dal 2026). Si riconoscono i riferimenti nella domanda (`lib/norms/refs.ts`: leggi, d.lgs., d.l., d.p.r., r.d., articoli di c.c. / c.p.c. / c.p.), si ricava la data con la ricerca avanzata e si legge l'articolo con `dettaglio-atto-urn`. Allegati verificati: c.c. `;262:2`, c.p.c. `;1443:1`, c.p. `;1398:1`. La ricerca per parole dell'API non ordina per pertinenza: non usata.
- **EUR-Lex:** endpoint SPARQL di Cellar; titolo ufficiale per CELEX e ricerca full-text nei titoli italiani (`bif:contains`, 3 poi 2 parole). Testo degli articoli UE: non ancora.
- Cache delle risposte: 30 giorni nella tabella `norms_cache`.
