# Brand

Uso interno di un solo studio: niente lancio pubblico. Il nome serve comunque a non usare mai l'identità dell'originale.

## Nome

**Macalegge**, scelto dallo studio il 2026-11-29.

## Controlli

Sono controlli di primo livello, non un parere sui marchi. Per un'app interna, non venduta e non pubblicata sugli store pubblici, il rischio è basso. Se un giorno diventasse un prodotto, i controlli "da fare" vanno fatti prima.

| controllo | esito | data |
| --- | --- | --- |
| ricerca web del nome esatto ("Macalegge") | nessun risultato | 2026-11-29 |
| marchi Italia/UE (UIBM, EUIPO eSearch, TMview) | da fare | — |
| WIPO Global Brand Database | da fare | — |
| dominio (es. macalegge.it) | da fare | — |
| somiglianza con l'originale | nessuna: suono, scrittura e significato diversi | 2026-11-29 |

## Sweep (nessuna traccia dell'originale nel codice)

`python3 .replica-pack/replica-brand/sweep.py <cartella> --config replica/brand.json` su `apps`, `packages`, `scripts`: pulito il 2026-11-29.

Trovato e corretto durante lo sweep: la cartella del progetto si chiamava `libra-replica` e il suo nome finiva nei percorsi salvati dall'app. Ora è `macalegge/`.

I colori dell'originale non sono stati rilevati (nessuno screenshot): `brand.json` ha la lista colori vuota. Il colore principale di Macalegge è ancora il segnaposto neutro (blu ardesia `#3a4a5e`).

## Da decidere

- Colore principale dello studio (se c'è un colore istituzionale, si mette in `tokens.json` e si rilancia `scripts/build-tokens.py`, che ricontrolla il contrasto).
- Logo: per ora solo il nome in testo nella sidebar.
