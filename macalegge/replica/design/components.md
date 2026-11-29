# Componenti

Base web: shadcn/ui su Radix (focus, tastiera e ARIA già corretti). Base mobile: componenti React Native nostri con gli stessi nomi, varianti e token (`tokens.ts`).
Icone: Lucide (web `lucide-react`, mobile `lucide-react-native`), 16 px nei controlli piccoli, 20 px altrove, tratto 1.75.
Caratteri: Inter per l'interfaccia, Source Serif 4 per il testo dei documenti e delle risposte lunghe (`text-reading`), IBM Plex Mono per numeri di ricorso e riferimenti. Tutti con licenza OFL.
Regola comune: solo classi di token (`bg-surface`, `text-muted`, `rounded-md`, `p-4`), mai hex o pixel nei componenti. Su mobile ogni area toccabile è almeno 44×44.

Stati comuni a tutti i controlli: default, hover (solo web), active/pressed, focus-visible (anello `focus` 2 px, scostato 2 px), disabled (opacità 0.5, nessun puntatore), loading (spinner + etichetta invariata, `aria-busy`).

---

### Button
- **Varianti:** primary (`bg-accent text-on-accent`, hover `accent-hover`), secondary (`bg-surface border border-border text-text`), ghost (trasparente, hover `bg-surface-2`), danger (`bg-danger text-on-danger`), link (`text-accent` sottolineato al hover).
- **Taglie:** sm 32 px alto, `text-sm`, `px-3`; md 40 px, `text-sm`, `px-4`; lg 44 px, `text-base`, `px-5`. Su mobile md e lg diventano 44 e 48.
- **A11y:** `<button>`; con solo icona serve `aria-label`; loading tiene il testo e aggiunge `aria-busy="true"`.
- **Usato in:** tutte le schermate.

### IconButton
- Quadrato 32 (sm) / 40 (md), raggio `md`, varianti ghost e secondary. Tooltip obbligatorio con lo stesso testo di `aria-label`.
- **Usato in:** sidebar, toolbar editor, azioni sotto le risposte.

### Input / Textarea
- `bg-bg border border-border-input rounded-md px-3 h-10 text-base` (16 px evita lo zoom su iOS). Placeholder `text-muted`.
- **Stati:** error (bordo `danger`, messaggio sotto in `text-sm text-danger` collegato con `aria-describedby`), disabled (`bg-surface`).
- Etichetta sempre visibile sopra (`text-sm font-medium`), mai solo il placeholder.
- **Usato in:** S01, S10, S18, S20, M01.

### Select, Checkbox, Switch, Radio
- Radix Select / Checkbox / Switch. Switch: binario 36×20, pallino 16, acceso `bg-accent`. Ogni controllo ha l'etichetta cliccabile.
- **Usato in:** S07 (fonti), S16, S18.

### Badge
- Pill `rounded-pill px-2 h-6 text-xs`. Varianti: neutral (`bg-surface-2 text-muted`), accent (`bg-accent-soft text-accent`), success, warning, danger (sfondo `*-soft`, testo del colore pieno).
- **Usato in:** stati documento, "Sola lettura", "Non pubblicato", conteggi.

### RiskBadge (esito di un Topic)
| esito | aspetto | icona | testo |
| --- | --- | --- | --- |
| none | success | `check-circle` | Nessun rischio |
| medium | warning | `alert-triangle` | Rischio medio |
| high | danger | `octagon-alert` | Rischio alto |
| not_verifiable | neutral | `help-circle` | Non verificabile |
| not_found | neutral, bordo tratteggiato | `search-x` | Non trovato |
| pending | neutral + spinner | — | In corso |
- Il colore non è mai l'unica informazione: icona e testo sempre presenti.
- **Usato in:** S12, S08, M06.

### RuleOutcome
- Riga: icona + testo dell'esito + regola + "Motivazione" espandibile.
- Partenza/fallback: `met` (success, "Soddisfatta"), `not_met` (danger, "Non soddisfatta"). Non accettabile: `detected` (danger, "Rilevata"), `not_detected` (success, "Non rilevata"). Comuni: `not_verifiable`, `pending`.
- Il conteggio della posizione è letterale: "2/3 soddisfatte · 1 non verificabile".
- **Usato in:** S12, M06.

### CitationPill
- Numero in pill `h-5 min-w-5 text-xs font-medium rounded-pill bg-accent-soft text-accent`, in linea col testo, `<button>` con `aria-label="Fonte 3: Cass. civ. n. …"`.
- **Varianti:** documento (icona file), norma (icona libro), giurisprudenza (icona martello), web (globo + bordo tratteggiato), archiviata (icona archivio al posto del logo).
- **A capo:** la pill resta attaccata alla parola che la precede e alla punteggiatura che la segue (`white-space: nowrap` su parola + pill + punto): mai un numero o un punto da soli a inizio riga.
- **Hover/focus:** HoverCard (sotto) dopo 300 ms; clic = apre il passaggio (documento) o il pannello citazioni.
- **Usato in:** S02, S12, S14, M03.

### HoverCard citazione
- Larghezza 360, `bg-bg shadow-pop rounded-lg p-4`. Riga 1: numero + tipo fonte + titolo (troncato, titolo intero al hover). Passaggio fino a 4 righe in `text-reading text-sm`. Fonte web: riga `text-warning` "Fonte web non verificata". Archiviata: "Versione non più in vigore · dal … al …".
- Raggiungibile da tastiera; si chiude con Esc.

### CitationCard (pannello citazioni)
- `border border-border rounded-lg p-4`, selezionata: bordo `accent` 2 px.
- Intestazione: tipo + titolo; corpo: passaggio con il numero; piede: "Mostra nella risposta", "Apri fonte" (icona link esterno se apre una nuova scheda), menu ⋯ ("Copia citazione", "Copia link").
- Sezioni del pannello: "Usate nella risposta" e "Trovate, anche pertinenti".
- **Usato in:** S08, S14 (tab Fonti), M04.

### Card
- `bg-bg border border-border rounded-lg shadow-card p-4`; cliccabile: hover `bg-surface`, tutta la card è il link (un solo elemento focusabile).
- **Usato in:** ProjectCard, PlaybookCard, DraftCard.

### Tabs
- Radix Tabs; lista con sottolineatura 2 px `accent` sulla scheda attiva, `text-muted` sulle altre. Frecce sinistra/destra tra le schede.
- Il contenuto di una scheda con una classe di display (`grid`, `flex`) deve avere anche `data-[state=inactive]:hidden`: altrimenti la classe vince sull'attributo `hidden` e la scheda nascosta occupa spazio.
- **Usato in:** S09, S13, S14 (pannello destro), S17, S18.

### Dialog / Sidesheet
- Dialog: larghezza 480 (sm) / 640 (md) / 960 (lg, Export), `rounded-lg shadow-sheet`, sfondo `overlay` al 50%. Titolo obbligatorio, focus intrappolato, Esc chiude, focus torna al pulsante d'origine.
- Sidesheet: piena altezza, largo `side-panel` (400), da sinistra (Progetti) o da destra (citazioni, versioni). Sotto 768 px diventa a tutto schermo.
- Su mobile: bottom sheet con maniglia, chiusura con trascinamento.
- **Usato in:** S03, S08, S10 (modale), S11, S15, S16, S20.

### Toast e centro notifiche
- Toast in basso a destra (web) / in alto (mobile), `bg-text text-bg rounded-md shadow-pop`, 6 s, pausa al hover, `role="status"`. Azione facoltativa ("Apri").
- Centro notifiche: campanella con punto non letto (`bg-accent` 8 px) e `aria-label="Notifiche, 2 non lette"`.

### Sidebar (web)
- Larga 264, compressa 64 (solo icone + tooltip). Blocco globale (Cerca, Home, Modelli) | separatore | nome del progetto attivo (apre il Sidesheet Progetti) | voci del progetto (Chat, Review, Stesura, File di progetto).
- Voce attiva: `bg-surface-2 text-text font-medium`, indicatore 2 px `accent` a sinistra, `aria-current="page"`.
- Sotto 1024 px diventa un drawer.

### TabBar (mobile)
- 4 voci: Chat, Progetti, Review, Notifiche; Impostazioni dal profilo. Icona + etichetta sempre visibili.

### Composer
- Contenitore `bg-bg border border-border-input rounded-lg p-3`, focus-within: anello `focus`.
- Riga strumenti: "+ Strumenti", "Ricerca" (split button: corpo on/off, chevron apre S07, icone fonti attive + `+N`), "Migliora", modalità, microfono, invio.
- **Stati:** vuoto (invio disabilitato), testo, file in caricamento (chip con progresso), file in errore (chip barrato, invio bloccato, motivo al hover), in generazione (invio diventa "Ferma").
- I pulsanti non vanno mai a capo (`nowrap`); sotto 480 px la riga strumenti si dispone su due righe e "Strumenti" diventa solo icona con etichetta accessibile.
- Invio con Enter, a capo con Shift+Enter. Bozza salvata per chat.
- **Usato in:** S02, S14 (pannello chat), M03.

### MessageBubble
- Utente: allineato a destra, `bg-surface-2 rounded-lg px-4 py-3`, oltre 15 righe "Mostra di più".
- Assistente: a tutta colonna, nessuno sfondo, `text-reading`; intestazione con modalità se non Standard; azioni al hover/focus (Copia, Rigenera, Esporta, Crea email); sotto: pill "03 fonti".
- Testo senza citazione nello stesso paragrafo di testo citato: nessuno stile speciale; avviso "risposta non fondata" come nota `text-sm text-muted` sotto la risposta.
- **Usato in:** S02, M03.

### ReasoningTray
- Riga chiusa: "Sto analizzando…" (con animazione puntini, ferma con reduced-motion) → "Ragionato per 12 secondi". Aperta: passi con titolo, fonte interrogata e risultati per titolo.
- `<button aria-expanded>`; il contenuto è un elenco, non testo selezionabile per "Chiedi".

### FileRow / FilePicker
- Riga 44 px: icona tipo, nome (troncato al centro: "Contratto_loc…_v3.pdf"), stato (Badge: In elaborazione / Pronto / Errore), data, menu ⋯.
- Picker: ricerca, albero cartelle a sinistra (web), selezione multipla con checkbox, conteggio "3 selezionati", conferma in basso. File non pronti: disabilitati con motivo.
- **Usato in:** S05, S11, M05.

### DocViewer
- PDF renderizzato per pagina (pdf.js), passaggio citato con `bg-highlight`, scroll automatico al passaggio, "Pagina 4 di 12". Barra: zoom, scarica, chiudi.
- Su mobile: a tutto schermo, pinch-to-zoom.

### EmptyState
- Icona 32 in `text-muted`, titolo `text-lg`, una frase, al massimo un'azione primaria. Testi propri per ogni schermata (es. Review vuota: "Nessuna review ancora. Scegli un playbook e un contratto per iniziare.").

### Skeleton
- Blocchi `bg-surface-2 rounded-md` con pulsazione lenta (ferma con reduced-motion). Per liste e card, non per testo in streaming.

### DataTable
- Intestazione `text-xs uppercase tracking-wide text-muted`, righe 44 px, bordo inferiore `border`, riga cliccabile = link. Filtri come chip sopra la tabella.
- **Usato in:** S09 (storico review), S13 (vista elenco), S19.

### EditorShell (stesura, solo web)
- TitleBar 56 px (percorso › nome documento, stato salvataggio, Salva, Cronologia, Pubblica), Toolbar 2 righe che collassano in menu da destra, pagina A4 a 794 px con ombra `card` su `bg-surface`, pannello destro 400 px (Chat · Commenti · Fonti), BottomBar 32 px (pagina, parole, zoom).
- Modifiche dell'AI in modalità Suggerimento: inserimenti sottolineati `success`, cancellazioni barrate `danger`, sempre anche con colore + stile del testo.
