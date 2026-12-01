-- Prove delle regole di accesso sulle tabelle usate dall'app (migrazione 4): chat, Review, bozze, pagine.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FALLITO: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); end $$;

\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set C '''cccccccc-0000-4000-8000-000000000003'''
\set P1 '''11111111-0000-4000-8000-000000000001'''
\set P2 '''22222222-0000-4000-8000-000000000002'''

-- studio con titolare A e collega B; C è un estraneo
insert into auth.users (id, email) values (:A, 'titolare@studio-prova.it');
select bootstrap_firm('Studio di prova', 'titolare@studio-prova.it');
select pg_temp.as_user(:A); set role authenticated;
insert into invitations (team_id, email, role, invited_by) values (my_team(), 'collega@studio-prova.it', 'member', :A);
insert into projects (id, team_id, owner_id, name, visibility) values
  (:P1, my_team(), :A, 'Riservata', 'private'), (:P2, my_team(), :A, 'Dello studio', 'team');
insert into documents (id, project_id, owner_id, name, mime_type, size_bytes, storage_path) values
  ('d1111111-0000-4000-8000-000000000001', :P1, :A, 'riservato.pdf', 'application/pdf', 10, 'p1/riservato'),
  ('d2222222-0000-4000-8000-000000000002', :P2, :A, 'studio.pdf', 'application/pdf', 10, 'p2/studio');
reset role;
insert into auth.users (id, email) values (:B, 'collega@studio-prova.it'), (:C, 'estraneo@esempio.it');
-- l'estrazione del testo la scrive il lavoro in background
set role service_role;
insert into document_pages (document_id, page, text) values
  ('d1111111-0000-4000-8000-000000000001', 1, 'testo riservato'), ('d2222222-0000-4000-8000-000000000002', 1, 'testo dello studio');
reset role;

-- chat: domanda e risposta le scrive il proprietario; nessun altro scrive nella sua chat
select pg_temp.as_user(:A); set role authenticated;
insert into chats (id, project_id, owner_id) values ('c1111111-0000-4000-8000-000000000001', :P2, :A);
insert into messages (chat_id, role, content) values ('c1111111-0000-4000-8000-000000000001', 'user', 'Domanda?');
insert into messages (chat_id, role, content, grounded, citations) values
  ('c1111111-0000-4000-8000-000000000001', 'assistant', 'Risposta [[1]]', true, '[{"number":1,"kind":"document"}]');
select pg_temp.check((select count(*) from messages) = 2, 'il proprietario scrive domanda e risposta con le citazioni');
reset role;
select pg_temp.as_user(:B); set role authenticated;
select pg_temp.check(not exists (select 1 from chats) and not exists (select 1 from messages), 'le chat sono private anche in una pratica condivisa');
do $$ begin
  insert into messages (chat_id, role, content) values ('c1111111-0000-4000-8000-000000000001', 'assistant', 'falso');
  raise exception 'FALLITO: un collega ha scritto nella chat di un altro';
exception when insufficient_privilege then raise notice 'ok  un collega non scrive nella chat di un altro';
end $$;
-- pagine del testo: solo dei documenti che si possono vedere
select pg_temp.check((select array_agg(text) from document_pages) = array['testo dello studio'], 'il collega legge solo le pagine dei documenti che vede');
-- review: il collega la lancia sulla pratica dello studio, non su quella riservata; gli esiti li scrive il servizio
insert into review_runs (id, project_id, playbook_snapshot, author_id, document_ids) values
  ('e1111111-0000-4000-8000-000000000001', :P2, '{}', :B, array['d2222222-0000-4000-8000-000000000002']::uuid[]);
select pg_temp.check((select count(*) from review_runs) = 1, 'il collega lancia una Review sulla pratica dello studio');
do $$ begin
  insert into review_runs (project_id, playbook_snapshot, author_id) values ('11111111-0000-4000-8000-000000000001', '{}', auth.uid());
  raise exception 'FALLITO: Review lanciata su una pratica riservata';
exception when insufficient_privilege then raise notice 'ok  nessuna Review sulle pratiche che non si vedono';
end $$;
update review_runs set status = 'done', results = '[{"x":1}]';
select pg_temp.check((select status from review_runs) = 'pending', 'gli esiti non si scrivono dalla sessione dell''utente');
reset role;
set role service_role;
update review_runs set status = 'done', results = '[{"x":1}]';
reset role;
select pg_temp.as_user(:B); set role authenticated;
select pg_temp.check((select status from review_runs) = 'done', 'il lavoro in background scrive gli esiti, il collega li legge');
-- bozze: sulla pratica dello studio sì, con versioni; su quella riservata no
insert into drafts (id, project_id, owner_id, name) values ('f1111111-0000-4000-8000-000000000001', :P2, :B, 'Contratto');
insert into draft_versions (draft_id, number, label, author_id, html) values ('f1111111-0000-4000-8000-000000000001', 1, 'starting_point', :B, '<p>x</p>');
select pg_temp.check((select count(*) from draft_versions) = 1, 'il collega crea una bozza con la sua prima versione');
do $$ begin
  insert into drafts (project_id, owner_id, name) values ('11111111-0000-4000-8000-000000000001', auth.uid(), 'Intrusa');
  raise exception 'FALLITO: bozza creata in una pratica riservata';
exception when insufficient_privilege then raise notice 'ok  nessuna bozza nelle pratiche che non si vedono';
end $$;
reset role;
-- il titolare vede la bozza del collega (pratica dello studio); l'estraneo non vede nulla
select pg_temp.as_user(:A); set role authenticated;
select pg_temp.check((select count(*) from drafts) = 1 and (select count(*) from review_runs) = 1, 'il titolare vede bozze e Review della pratica dello studio');
reset role;
select pg_temp.as_user(:C); set role authenticated;
select pg_temp.check(not exists (select 1 from drafts) and not exists (select 1 from draft_versions) and not exists (select 1 from review_runs)
  and not exists (select 1 from document_pages) and not exists (select 1 from playbooks), 'l''estraneo non vede bozze, Review, pagine né playbook');
reset role;
-- playbook: dello studio per default, modificabili solo da chi li ha creati
select pg_temp.as_user(:A); set role authenticated;
insert into playbooks (team_id, owner_id, name, topics) values (my_team(), :A, 'NDA', '[{"id":"t1"}]');
reset role;
select pg_temp.as_user(:B); set role authenticated;
select pg_temp.check((select count(*) from playbooks) = 1, 'il collega vede i playbook dello studio');
update playbooks set name = 'Cambiato';
select pg_temp.check((select name from playbooks) = 'NDA', 'il collega non modifica il playbook del titolare');
reset role;

-- archivio della giurisprudenza (migrazione 6): lo scrive il ruolo di servizio, lo legge chiunque sia collegato
set role service_role;
insert into case_decisions (id, court, seat, decision_type, number, year, dataset, search)
  values ('corte_costituzionale:2025:1', 'corte_costituzionale', 'Corte costituzionale', 'sentenza', '1', 2025, 'prova', to_tsvector('simple', 'recess'));
insert into case_headnotes (decision_id, number, text) values ('corte_costituzionale:2025:1', '1', 'massima');
insert into case_sync_log (source, started_at, added) values ('corte', now(), 1);
reset role;
select pg_temp.as_user(:C); set role authenticated;
select pg_temp.check((select count(*) from case_decisions where search @@ to_tsquery('simple', 'recess:*')) = 1
  and (select count(*) from case_headnotes) = 1 and (select count(*) from case_sync_log) = 1, 'chi è collegato legge l''archivio della giurisprudenza');
do $$ begin
  insert into case_decisions (id, court, seat, decision_type, number, year, dataset) values ('x', 'tar', 'TAR', 'sentenza', '1', 2026, 'falso');
  raise exception 'FALLITO: decisione inserita da un utente';
exception when insufficient_privilege then raise notice 'ok  nessun utente scrive nell''archivio della giurisprudenza';
end $$;
reset role;
set role service_role;
insert into law_articles (id, code, article, text, url, nir_id, search) values ('cc:1575', 'cc', '1575', 'Il locatore deve', 'https://x', 'it:x', to_tsvector('simple', 'locat'));
reset role;
select pg_temp.as_user(:C); set role authenticated;
select pg_temp.check((select count(*) from law_articles where search @@ to_tsquery('simple', 'locat:*')) = 1, 'chi è collegato legge gli articoli dei codici');
do $$ begin
  update law_articles set text = 'falso';
  if exists (select 1 from law_articles where text = 'falso') then raise exception 'FALLITO: articolo modificato da un utente'; end if;
  raise exception 'FALLITO: nessun errore';
exception when insufficient_privilege then raise notice 'ok  nessun utente modifica gli articoli dei codici';
end $$;
reset role;
select pg_temp.check(not has_table_privilege('anon', 'law_articles', 'select'), 'senza accesso gli articoli non si leggono');
select pg_temp.check(not has_table_privilege('anon', 'case_decisions', 'select') and not has_table_privilege('anon', 'case_headnotes', 'select'),
  'senza accesso l''archivio non si legge');

\echo 'Tutte le prove sulle tabelle dell''app sono passate.'
