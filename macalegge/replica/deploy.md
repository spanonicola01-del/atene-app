# Messa online — Macalegge

Decisione del 01/12/2026: **prova privata** su Render (Francoforte; database Supabase in Irlanda, entrambi in UE), solo su invito, **solo documenti inventati**.
Serve a verificare con il progetto Supabase vero login, inviti, dati e archivio dei file. Non è il rilascio per lo studio.

## Controlli prima della messa online (01/12/2026)

| Controllo | Esito |
|---|---|
| Prove nel browser (`npm run e2e`, `npm run e2e:pg`) | 28/28 su file JSON e 28/28 su Postgres locale |
| Prove unitarie (`npm test`, `npm run test:pg`), accesso SQL (`npm run db:test`) | tutte passate; 10/10 scenari su Postgres; 39 controlli SQL |
| Build di produzione (`npm ci && npm run build`) | passa, senza avvisi; avvio sulla porta `PORT` verificato |
| Nome (`sweep.py`) | pulito nel codice di Macalegge (gli unici riferimenti sono nella cartella degli strumenti `.replica-pack/`, che non va online) |
| Difetti aperti S1/S2 | nessuno (BUG-001/002/003 corretti) |
| Parità (`parity.py`) | 41,1/100, 9 indispensabili su 25 completi: **non pronto per l'uso vero**. Mancano tra l'altro storico delle chat, gestione completa delle pratiche, esportazione in Word/PDF, app mobile, Cassazione |
| Informativa privacy, condizioni d'uso | da scrivere prima dell'uso vero (elenco dei fornitori in `backend.md`) |
| Cancellazione dell'account | da fare prima dell'uso vero |

## Render — impostazioni del servizio

New → Web Service → repository `spanonicola01-del/atene-app`.

| Campo | Valore |
|---|---|
| Name | `macalegge` |
| Region | Frankfurt (EU Central) |
| Branch | `ccr-c0a9db12-6qf5c6` (finché non c'è un ramo principale per Macalegge) |
| Root Directory | `macalegge` |
| Runtime | Node |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Instance Type | Free per la prova (si spegne dopo 15 minuti senza visite); Starter per l'uso vero |
| Health Check Path | `/login` |
| Disk | non serve: archivio della giurisprudenza nel database (migrazione 6), file nello Storage di Supabase |

Variabili d'ambiente (Environment). I valori segreti si copiano da Supabase direttamente in Render, mai in chat:

| Variabile | Valore |
|---|---|
| `NODE_VERSION` | `22` |
| `SUPABASE_URL` | Supabase → Project Settings → Data API → Project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Supabase → Project Settings → API Keys → Publishable key |
| `SUPABASE_SECRET_KEY` | Supabase → Project Settings → API Keys → Secret key (segreta) |
| `DATABASE_URL` | Supabase → Connect → Direct → **Transaction pooler** (porta 6543), incollata **così com'è**, con `[YOUR-DATABASE-PASSWORD]` dentro. Il pooler serve anche perché Render si collega in IPv4 |
| `DATABASE_PASSWORD` | la password del database (segreta), da sola: l'app la mette al posto del segnaposto. Evita di modificare a mano la riga lunga |
| `SITE_URL` | l'indirizzo che Render assegna (es. `https://macalegge.onrender.com`), da aggiungere dopo il primo avvio |
| `MACALEGGE_AI` + `GEMINI_API_KEY` | facoltative: Gemini per le prove (solo documenti inventati). Senza, l'app risponde in modalità di prova senza AI |

## Dopo il primo avvio

1. Supabase → Authentication: registrazioni libere disattivate; Site URL e Redirect URLs con l'indirizzo di Render
   (`<indirizzo>/auth/confirm**`); modelli email in italiano (testi in `backend.md`).
2. Primo titolare: Authentication → Users → Add user → Create new user (email del titolare, "Auto Confirm User");
   poi nel SQL Editor `select bootstrap_firm('Nome dello studio', 'email@titolare.it');`.
3. Archivio della giurisprudenza: Impostazioni → Archivio della giurisprudenza → **Aggiorna l'archivio** (solo amministratori;
   alcuni minuti, si può ripetere). Va nel database Supabase: due anni occupano circa 120 MB dei 500 MB del piano gratuito.
4. Prova del flusso: accesso con il link via email, nuova pratica, caricamento del contratto di esempio, domanda in chat,
   Review con il playbook di esempio, bozza. Poi un invito a una seconda email e la prova che non vede le pratiche private.

Il servizio email incluso in Supabase manda solo agli indirizzi dei membri del progetto Supabase e pochissime email l'ora:
per la prova va bene con la propria email; per invitare altre persone serve un fornitore SMTP (vedi `backend.md`).

## Da tenere d'occhio nella prima settimana

- Render → Logs: errori del server (le righe di Macalegge sono in italiano, per esempio "giudizio della regola … non riuscito").
- Supabase → Logs → Auth: invii dei link e accessi.
- Render → Metrics: memoria (l'elaborazione dei PDF ne usa) e riavvii.
- Supabase → Database → Usage: spazio occupato (piano gratuito: 500 MB).

## Stato della prova privata (30/11/2026)

Online su `https://atene-app.onrender.com` (Render, piano gratuito per ora) con il progetto Supabase vero:
accesso con il link via email, pratica creata, documento caricato nell'archivio privato ed elaborato, domanda in chat
con risposta di Gemini (`MACALEGGE_AI=gemini`, `MACALEGGE_GEMINI_MODEL=gemini-4-hydrogen`) e citazione verificata.
Problemi incontrati e risolti: `DATABASE_URL` modificata a mano (ora password a parte in `DATABASE_PASSWORD`),
permessi sulle tabelle (migrazione 5), indirizzi `localhost:10000` nei reindirizzamenti, link dei modelli email standard.

Restano: chiave segreta di Supabase da sostituire (era comparsa in uno screenshot), SMTP proprio (limite di poche
email l'ora del servizio incluso in Supabase), piano Starter per l'uso vero (il piano gratuito si spegne e può
interrompere le Review lunghe).

### Archivio della giurisprudenza nel database (01/12/2026)

Prima stava in un file sul disco del server, che il piano gratuito di Render non ha. Ora sta in Supabase
(tabelle `case_decisions`, `case_headnotes`, `case_sync_log`): le legge chi è collegato, le scrive solo il ruolo di servizio.
1. Supabase → SQL Editor: incollare ed eseguire `supabase/migrations/20261201000006_caselaw.sql`.
2. Render: deploy dell'ultima versione; la variabile `MACALEGGE_DATA_DIR` si può togliere.
3. Macalegge → Impostazioni → Archivio della giurisprudenza → Aggiorna l'archivio.

Misure in locale: archivio completo di due anni (55.190 decisioni) = 118 MB nel database, ricerca 22 ms;
aggiornamento entro 256 MB di memoria (Render Free ne ha 512).

### Codici nell'archivio (01/12/2026)

Costituzione (art. 1-139), preleggi, codice civile e codice di procedura civile, testo vigente da Normattiva Open Data
(CC BY 4.0): la collezione ufficiale "Codici" (un file JSON di ~9 MB) più la Costituzione articolo per articolo.
Gli articoli abrogati si scartano; 4.169 articoli in tutto. Servono alla fonte "Leggi e regolamenti": oltre ai riferimenti
scritti ("art. 1571 c.c."), la domanda per argomento trova gli articoli pertinenti ("obblighi del locatore" → art. 1575 c.c.).
1. Supabase → SQL Editor: eseguire `supabase/migrations/20261201000007_law_articles.sql`.
2. Impostazioni → Archivio della giurisprudenza → Aggiorna l'archivio (scarica anche i codici; si può ripetere per
   avere le ultime modifiche).

### Altri codici e GDPR (01/12/2026)

Aggiunti dalla stessa collezione "Codici" di Normattiva: codice penale, codice di procedura penale, codice del processo
amministrativo, codice dei contratti pubblici (d.lgs. 36/2023, senza gli allegati tecnici), codice del consumo, codice
della privacy; GDPR in italiano da Cellar (Ufficio delle pubblicazioni UE). 6.731 articoli in tutto.
Riconosciuti anche i riferimenti scritti: "art. 640 c.p.", "art. 309 c.p.p.", "art. 29 c.p.a.", "art. 33 cod. consumo",
"art. 6 GDPR", "art. 108 d.lgs. 36/2023". Nella ricerca su Postgres le parole rare pesano di più (come nell'archivio locale).
1. Supabase → SQL Editor: eseguire `supabase/migrations/20261201000008_more_codes.sql`.
2. Impostazioni → Aggiorna l'archivio.
