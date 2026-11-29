# Piano di test: Macalegge

Build: d8663c3 + modifiche di questa fase  Data: 2026-11-29  Ambiente: locale, server di produzione Next.js, dati di prova (`e2e/global-setup.ts`)
Esecuzione: `npm run build && npm run e2e` (Chromium 1440×900 e Pixel 7). Ogni test fallisce anche con errori in console o risposte 5xx; le schermate passano una scansione axe (WCAG 2.2 AA, si bloccano le violazioni gravi e critiche).

| caso | flusso | tipo | passi | atteso | auto | esito |
| --- | --- | --- | --- | --- | --- | --- |
| F01-H1 | domanda con fonti | normale | domanda sul recesso, clic sulla citazione | risposta citata, documento aperto con la frase evidenziata e visibile | e2e | ok |
| F01-E1 | | doppio clic su Invia | doppio clic | una sola domanda | e2e | ok |
| F01-E2 | | accenti, emoji, 3.600 caratteri | invio | risposta senza errori | e2e | ok |
| F01-E3 | | ricaricamento a metà | testo scritto, ricarica | la bozza della domanda resta | e2e | ok |
| F01-N1 | | nessun risultato | domanda fuori tema | avviso "non si basa su nessuna fonte", nessuna citazione | e2e | ok |
| F01-K1 | | solo tastiera | Tab fino al composer, Invio, focus sulla citazione, Invio | documento aperto; anello di focus visibile | e2e | ok |
| F01-I1 | | stessa chiave di idempotenza | due POST identici | una sola domanda salvata | e2e (API) | ok |
| F01-G1 | | giurisprudenza | domanda sul licenziamento con fonte Corte costituzionale | citazione con link alla scheda ufficiale, nuova scheda | e2e (indice locale) | ok |
| F01-L1 | | normativa | "art. 1571 c.c." | link URN Normattiva all'articolo | e2e (rete) | ok |
| F02-N1 | playbook | modulo vuoto | Salva | errori con la posizione ("Tema 1 …") | e2e | ok |
| F02-H1 | | creazione | nome, tema, regole, Salva | indirizzo definitivo, conferma visibile | e2e | ok |
| F02-E1 | | due schede | salva in A, poi in B | B avvisata del conflitto, nessuna sovrascrittura | e2e | ok |
| F03-H1 | review | normale | scelta documento, avvio | 4 temi, "Non trovato" solo per quello assente | e2e | ok |
| F03-K1 | | tastiera | Invio sul pulsante, Esc | finestra chiusa, focus di nuovo sul pulsante | e2e | ok |
| F05-H1 | stesura | normale | bozza vuota, titolo, Ctrl+S, ripristino, download | nome automatico, versione salvata, ripristino, .docx valido | e2e | ok |
| F05-E1 | | due schede | stessa bozza in due schede | la seconda in sola lettura con avviso | e2e | ok |
| F07-H1 | file | normale | carica .txt | stato "Pronto" senza ricaricare | e2e | ok |
| F07-N1 | | formato sbagliato | carica .png | messaggio chiaro, nessun file | e2e | ok |
| F07-N2 | | file vuoto | carica file vuoto | rifiutato | e2e | ok |
| X-404 | navigazione | pratica o documento inesistenti, percorso con ../ | apertura | 404 | e2e | ok |
| X-API | API | input non validi | corpo vuoto, chiave non UUID, testo vuoto, fonte sconosciuta, review senza documenti, salvataggio bozza senza sessione | 400 | e2e | ok |
| M-1 | telefono | menu, domanda, fonti | Pixel 7 | cassetto, fonti a tutto schermo, niente scroll orizzontale | e2e | ok |
| M-2 | telefono | pannello fonti | apertura | dentro lo schermo | e2e | ok |
| A11Y | tutte | scansione axe | chat (vuota, con risposta, con giurisprudenza), documento, file, review, finestra, esito, editor playbook (anche con errori), stesura, editor, home, modelli, accesso, componenti, cerca, impostazioni, chat su telefono | nessuna violazione grave o critica | e2e | ok |

Stabilità: tre esecuzioni consecutive, 28/28 ogni volta.

## Da verificare a mano (non automatizzato)

- Screen reader reale (VoiceOver, NVDA) su chat, citazioni, esito della review, editor.
- Tema scuro: il contrasto è verificato sui token (48 coppie), non con axe sulle pagine.
- Safari e iPhone reali; rete lenta e offline.
- Le tre funzioni con Claude (chat, giudice della Review, riscrittura): richiedono ANTHROPIC_API_KEY.
- Login, inviti, permessi tra utenti: arrivano con Supabase (fase Backend); oggi l'app non ha utenti.
