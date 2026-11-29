# Difetti

Severità: S1 perdita di dati, sicurezza, flusso principale bloccato; S2 funzione rotta senza alternativa; S3 rotta con alternativa o visibilmente sbagliata; S4 estetica.
I difetti trovati e corretti nelle fasi precedenti sono nel registro di costruzione (`build-log.md`); qui quelli della fase Test.

### BUG-001: il clic del mouse su una citazione non apre il documento

- Severità: S2
- Flusso / caso: F01 / F01-H1
- Schermata: S02 Chat
- Build: dopo d8663c3  Browser: Chromium 1.63, 1440 px

Passi
1. Fare una domanda con risposta citata.
2. Cliccare con il mouse sul numero della citazione.

Atteso: si apre il documento al passaggio evidenziato.
Effettivo: non succede nulla; si apre il pannello delle fonti. Con la tastiera funzionava.
Causa: alla pressione del pulsante la citazione riceveva il focus, il focus apriva il pannello delle fonti, la colonna della chat si restringeva e la citazione si spostava prima del rilascio: il clic finiva altrove.
Stato: corretto — il focus evidenzia la scheda solo se il pannello è già aperto (`components/chat-view.tsx`). Coperto da F01-H1.

### BUG-002: campo file nascosto senza etichetta e raggiungibile con Tab

- Severità: S3 (axe: critical, "Form elements must have labels")
- Flusso / caso: F07 / F07-H1
- Schermata: S05 File di progetto (e la finestra "Nuova bozza")

Passi
1. Aprire File di progetto con uno screen reader o premere Tab.

Atteso: il caricamento si fa dal pulsante "Carica documenti"; il campo nascosto non compare.
Effettivo: un campo senza nome, invisibile, riceveva il focus.
Stato: corretto — `aria-label` e `tabIndex={-1}` su entrambi i campi file. Coperto dalla scansione axe di F07-H1.

### BUG-003: la conferma "Playbook salvato." spariva subito

- Severità: S3
- Flusso / caso: F02 / F02-H1, F02-E1
- Schermata: S10 Editor playbook

Passi
1. Modificare un playbook esistente e salvare.

Atteso: la conferma resta visibile.
Effettivo: a volte non si vedeva affatto (il test falliva una volta su due).
Causa: dopo il salvataggio la pagina si ricaricava e l'editor, legato alla data di modifica, veniva ricreato perdendo la conferma.
Stato: corretto — niente ricaricamento (la versione nuova arriva nella risposta), editor legato all'id. Tre esecuzioni consecutive senza errori.

## Da controllare

- La prova della Review nella vecchia suite manuale è fallita una volta su quattro subito dopo il riavvio del server; la nuova suite (server avviato da Playwright) non l'ha mai mostrato in tre giri.
