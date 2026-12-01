-- Altri codici nell'archivio: penale, procedura penale, processo amministrativo, contratti pubblici, consumo,
-- privacy (Normattiva) e GDPR (EUR-Lex). Si allarga solo l'elenco dei codici ammessi.
alter table law_articles drop constraint if exists law_articles_code_check;
alter table law_articles add constraint law_articles_code_check
  check (code in ('cost', 'preleggi', 'cc', 'cpc', 'cp', 'cpp', 'cpa', 'contratti', 'consumo', 'privacy', 'gdpr'));
