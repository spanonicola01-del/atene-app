# Backend — Macalegge

Stato al 01/12/2026. Supabase (progetto `macalegge`, regione West EU, Irlanda (eu-west-1)), uso interno di un solo studio,
ingresso solo su invito, accesso con link via email. Nessun pagamento.

## Cosa c'è

| Parte | Stato | Dove |
|---|---|---|
| Schema | pronto, provato su Postgres 16 locale; la migrazione 4 allinea chat, playbook, Review e bozze all'app | `supabase/migrations/` |
| Regole di accesso (RLS) | pronte, provate | `supabase/migrations/…_rls.sql` |
| Ingresso su invito, primo avvio, elenco persone | pronto, provato (26 controlli) | `supabase/migrations/…_auth.sql`, `supabase/tests/access.test.sql` |
| Regole sulle tabelle dell'app (chat, Review, bozze, pagine, playbook) | pronte, provate (13 controlli) | `supabase/tests/app.test.sql` |
| Login con link via email | pronto; provato con un Supabase finto (non raggiungibile) | `apps/web/proxy.ts`, `app/login`, `app/auth/*` |
| Inviti e persone dello studio | pronto, **non provato con Supabase vero** | `app/(global)/settings` |
| Dati dell'app (pratiche, documenti, chat, Review, bozze) | **su Postgres** con `DATABASE_URL`, come la persona collegata (regole di accesso); provati su Postgres locale: 10 scenari + 28 prove nel browser. Senza `DATABASE_URL` resta il file JSON di prova | `apps/web/lib/db/` |
| Nuova pratica | pronta (Home), visibile a chi la crea o a tutto lo studio | `app/(global)/home` |
| File caricati | su disco in locale; nella cartella privata `documents` di Supabase Storage online (**non ancora provato con Supabase vero**) | `apps/web/lib/db/files.ts` |
| Lavori pianificati (sincronizzazione giurisprudenza) | script a mano; da pianificare | `apps/web/scripts/sync-caselaw.ts` |

**Progetto Supabase:** creato dallo studio (Irlanda, eu-west-1, piano gratuito). Migrazioni applicate il 30/11/2026 dal SQL Editor
(un solo file con le tre migrazioni) e verificate: 30 tabelle, 0 senza RLS, trigger degli inviti presente, 4 funzioni.
Restano da fare: registrazioni libere disattivate, URL e modelli email (con l'indirizzo dell'app online), primo titolare.

**Migrazione 4 applicata al progetto Supabase** il 01/12/2026 dal SQL Editor, in cinque parti nell'ordine del file
(incollata intera, l'editor l'aveva spezzata). Verificata: 24 tabelle, 0 senza RLS, colonna `messages.citations`,
`drafts`/`draft_versions`/`document_pages` presenti, cartella `documents` in Storage.
Le prossime migrazioni conviene applicarle a parti brevi, una per scheda.

**Migrazione 5 (`…_grants.sql`):** i progetti Supabase recenti non danno più in automatico i permessi sulle tabelle
create da SQL ai ruoli `authenticated` e `service_role`: online la prima lettura dava "permission denied for table
projects". La migrazione li concede in modo esplicito (nessun permesso al ruolo `anon`). Le prove locali ora partono
senza permessi automatici, come Supabase, e senza questa migrazione falliscono.

**Prossimo passo:** mettere l'app online (fase Deploy) e provare login, inviti, dati e archivio dei file con il progetto vero.
Fino ad allora, **nessun documento vero dei clienti**.

Prove:
- `npm run db:test`: Postgres locale temporaneo, migrazioni da zero, 39 controlli di accesso in SQL.
- `npm run test:pg`: gli scenari del livello dati su Postgres locale, con un utente di prova e un estraneo.
- `npm run e2e:pg` (dopo `npm run build`): tutte le prove nel browser con l'app sul database locale.
- `npm test`, `npm run e2e`: le stesse prove sul file JSON.

**Come l'app usa il database:** connessione diretta a Postgres (`DATABASE_URL`, pooler di Supabase). Ogni operazione è
una transazione che imposta `request.jwt.claims` con l'utente verificato da Supabase Auth e passa al ruolo `authenticated`:
valgono le stesse regole di accesso delle API di Supabase. Elaborazione dei documenti, esecuzione delle Review e testo delle
bozze pubblicate usano il ruolo `service_role`, sempre dopo che la richiesta della persona è passata dalle regole.
L'utente di prova fisso (`MACALEGGE_LOCAL_USER`) vale solo con un database su localhost e senza Supabase Auth.

## Variabili d'ambiente (solo sul server)

Senza `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` l'app resta in modalità di prova senza login.
Nessuna ha il prefisso `NEXT_PUBLIC_`: si leggono all'avvio e non finiscono nel codice del browser.

| Variabile | Da dove | Note |
|---|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | Project Settings → API Keys → Publishable key | `sb_publishable_…` |
| `SUPABASE_SECRET_KEY` | Project Settings → API Keys → Secret key | `sb_secret_…`. Segreta: salta le regole di accesso. Serve solo per gli inviti |
| `SITE_URL` | l'indirizzo pubblico dell'app | per i link nelle email; senza, si usa quello della richiesta |
| `DATABASE_URL` | Connect → Direct → **Transaction pooler** (porta 6543), incollata così com'è | con `[YOUR-DATABASE-PASSWORD]` dentro e la password in `DATABASE_PASSWORD`, oppure con la password già al suo posto. Senza, l'app usa il file JSON di prova |
| `DATABASE_PASSWORD` | la password del database | segreta; l'app la inserisce (codificata) al posto del segnaposto |
| `ANTHROPIC_API_KEY` / `MACALEGGE_AI` | — | servizio AI (vedi `lib/ai/index.ts`) |

Il file `apps/web/.env.example` va aggiornato a mano con questi nomi (gli strumenti di Claude non possono modificare i file `.env*`);
le righe `STRIPE_*` che contiene non servono.

## Impostazioni da fare nel pannello di Supabase (a mano)

1. **Authentication → Sign In / Providers**: "Allow new users to sign up" **disattivato**; provider Email attivo,
   "Confirm email" attivo. Nessun altro provider.
2. **Authentication → URL Configuration**: Site URL = indirizzo dell'app; Redirect URLs: `<indirizzo>/auth/confirm**`
   (e `http://localhost:3000/auth/confirm**` per le prove).
3. **Authentication → Emails → Templates** (testi in italiano, link che passa dal server dell'app, così funziona
   anche aprendo l'email su un altro dispositivo):
   - *Magic Link* — oggetto `Il tuo link per entrare in Macalegge`; corpo:
     `<p>Per entrare in Macalegge apri questo link. Vale una sola volta e per poco tempo.</p><p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=email">Entra in Macalegge</a></p><p>Se non l'hai chiesto tu, ignora questa email.</p>`
   - *Invite user* — oggetto `Invito a Macalegge`; corpo:
     `<p>Lo studio ti ha invitato a usare Macalegge.</p><p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=invite">Accetta l'invito ed entra</a></p>`
4. **Authentication → Emails → SMTP**: il servizio email incluso in Supabase manda pochissime email l'ora ed è solo per prove.
   Per l'uso vero serve un fornitore (per esempio Resend o Postmark) con il dominio dello studio.
5. **Primo titolare**: Authentication → Users → "Add user" con l'email del titolare; poi nel SQL Editor
   `select bootstrap_firm('Nome dello studio', 'email@titolare.it');`. Da lì in poi le persone si invitano da Impostazioni.
6. **Database → Backups**: controllare che i backup giornalieri siano attivi (nel piano a pagamento lo sono).

## Modelli email standard (senza SMTP proprio)

Sul piano gratuito Supabase non permette di cambiare i modelli email senza un SMTP proprio: partono quelli standard,
in inglese. L'app accetta tutte le forme del link (`app/auth/confirm/route.ts`):
- link di accesso standard: arriva con `?code=` (flusso PKCE) e funziona solo nello stesso browser in cui è stato chiesto;
- invito standard: i dati di accesso sono dopo `#`; una pagina minima li manda a `/auth/session`, che accetta solo
  richieste da Macalegge stesso e li fa verificare a Supabase;
- con un SMTP proprio e i modelli in italiano sopra: `?token_hash=`, che funziona su qualsiasi dispositivo.

## Come funziona l'ingresso

- L'amministratore invita da Impostazioni → l'app registra l'invito (il database accetta solo se è amministratore),
  poi Supabase manda l'email. Supabase crea l'utente subito, e il trigger lo fa entrare nello studio: finché non fa il
  primo accesso compare come «in attesa». Per annullare un invito già mandato si toglie la persona.
- Chi ha già un account (per esempio tolto e reinvitato) rientra con `accept_invitation_for_existing_user`, solo con un invito valido.
- Il modulo di accesso manda il link solo a chi ha un account (`shouldCreateUser: false`) e risponde allo stesso modo
  per tutti, così non rivela chi è dello studio; mostra un errore solo se il servizio non risponde o se ci sono troppe richieste.
- Uscita da questo dispositivo o da tutti (Impostazioni → Il tuo account).

## Controlli di sicurezza

- [x] segreti solo in variabili d'ambiente del server; `.env*` in `.gitignore`; nessuna chiave nel codice del browser
- [x] input validato sul server (zod / controlli) nelle azioni di accesso e inviti; le route dati esistenti validano con zod
- [x] autorizzazione: regole di accesso su ogni tabella, provate con un secondo utente, un estraneo e una persona tolta
- [ ] autorizzazione nelle route dati: arriva con lo spostamento dei dati in Supabase (oggi le protegge solo il proxy)
- [x] limiti sull'invio delle email di accesso (quelli di Supabase; l'app mostra "troppe richieste")
- [ ] caricamenti in un bucket Supabase separato, con limiti di tipo e dimensione (oggi: limiti nell'app, file su disco)
- [x] niente dati personali negli indirizzi delle pagine né nei log (i log riportano solo codici d'errore)
- [x] dipendenze controllate: `npm audit` senza vulnerabilità (30/11/2026)
- [ ] informativa privacy con tutti i fornitori: Supabase (dati e email), fornitore SMTP, servizio AI scelto
      (Anthropic; Google Gemini e GitHub Models solo per prove con documenti inventati), hosting
- [ ] valutare con lo studio gli obblighi su segreto professionale e GDPR (contratto con i fornitori, DPA)
