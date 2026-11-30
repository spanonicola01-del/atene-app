-- Prove delle regole di accesso e degli inviti. Si eseguono con scripts/db-test.sh (Postgres locale).
-- Ogni controllo che fallisce interrompe lo script con un errore che dice quale.
\set ON_ERROR_STOP on
\set QUIET on

create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not coalesce(ok, false) then raise exception 'FALLITO: %', what; end if; raise notice 'ok  %', what; end $$;
-- "agisci come" un utente collegato, come fa Supabase con il token della richiesta
create function pg_temp.as_user(uid uuid) returns void language plpgsql as $$
begin perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, false); end $$;

-- persone di prova (tutte inventate)
\set A '''aaaaaaaa-0000-4000-8000-000000000001'''
\set B '''bbbbbbbb-0000-4000-8000-000000000002'''
\set C '''cccccccc-0000-4000-8000-000000000003'''
\set D '''dddddddd-0000-4000-8000-000000000004'''
\set E '''eeeeeeee-0000-4000-8000-000000000005'''

-- il titolare viene creato dal pannello di Supabase, poi si crea lo studio
insert into auth.users (id, email) values (:A, 'titolare@studio-prova.it');
select pg_temp.check(bootstrap_firm('Studio di prova', 'Titolare@Studio-Prova.it') is not null, 'il primo avvio crea lo studio e il titolare (email senza distinzione di maiuscole)');
select pg_temp.check((select role from team_members where user_id = :A) = 'owner', 'il titolare ha il ruolo owner');

-- il titolare invita: un collega, uno poi revocato, uno scaduto
select pg_temp.as_user(:A); set role authenticated;
insert into invitations (team_id, email, role, invited_by) values (my_team(), 'collega@studio-prova.it', 'member', :A);
insert into invitations (team_id, email, role, invited_by) values (my_team(), 'revocato@esempio.it', 'member', :A);
update invitations set revoked_at = now() where email = 'revocato@esempio.it';
insert into invitations (team_id, email, role, invited_by, expires_at) values (my_team(), 'scaduto@esempio.it', 'member', :A, now() - interval '1 day');
select pg_temp.check((select count(*) from invitations) = 3, 'il titolare vede gli inviti dello studio');
-- una pratica privata del titolare e una condivisa con lo studio, con un documento
insert into projects (id, team_id, owner_id, name, visibility) values
  ('11111111-0000-4000-8000-000000000001', my_team(), :A, 'Pratica riservata', 'private'),
  ('22222222-0000-4000-8000-000000000002', my_team(), :A, 'Pratica dello studio', 'team');
insert into documents (project_id, owner_id, name, mime_type, size_bytes, storage_path) values
  ('11111111-0000-4000-8000-000000000001', :A, 'contratto.pdf', 'application/pdf', 1000, 'p1/contratto.pdf');
reset role;

-- le persone entrano dal link dell'invito (Supabase crea l'utente); l'estraneo non ha invito
insert into auth.users (id, email) values
  (:B, 'Collega@Studio-Prova.it'), (:C, 'estraneo@esempio.it'), (:D, 'revocato@esempio.it'), (:E, 'scaduto@esempio.it');
select pg_temp.check((select role from team_members where user_id = :B) = 'member', 'il collega invitato entra nello studio come member');
select pg_temp.check((select accepted_at is not null from invitations where email = 'collega@studio-prova.it'), 'l''invito del collega risulta accettato');
select pg_temp.check(not exists (select 1 from team_members where user_id in (:C, :D, :E)), 'estraneo, invito revocato e invito scaduto: nessuno entra');
select pg_temp.check((select count(*) from profiles) = 5, 'ogni utente ha il suo profilo');

-- il collega: vede la pratica dello studio, non quella riservata; non può invitare
select pg_temp.as_user(:B); set role authenticated;
select pg_temp.check((select array_agg(name order by name) from projects) = array['Pratica dello studio'], 'il collega vede solo la pratica condivisa');
select pg_temp.check(not exists (select 1 from documents), 'il collega non vede il documento della pratica riservata');
select pg_temp.check(not exists (select 1 from invitations), 'il collega non vede gli inviti');
select pg_temp.check((select count(*) from team_directory()) = 2, 'il collega vede le due persone dello studio');
do $$ begin
  insert into invitations (team_id, email, role, invited_by) values (my_team(), 'altro@esempio.it', 'member', auth.uid());
  raise exception 'FALLITO: un member ha potuto invitare';
exception when insufficient_privilege then raise notice 'ok  un member non può invitare';
end $$;
delete from team_members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
reset role;
select pg_temp.check(exists (select 1 from team_members where user_id = :A), 'un member non può togliere il titolare');

-- l'estraneo: nulla
select id as tid from teams \gset
select set_config('test.team', :'tid', false);
select pg_temp.as_user(:C); set role authenticated;
select pg_temp.check(not exists (select 1 from projects) and not exists (select 1 from teams) and not exists (select 1 from documents),
  'l''estraneo non vede studio, pratiche né documenti');
select pg_temp.check((select count(*) from team_directory()) = 0, 'l''estraneo non vede le persone dello studio');
select pg_temp.check(my_team() is null, 'l''estraneo non ha uno studio');
do $$ begin
  insert into projects (team_id, owner_id, name) values (current_setting('test.team')::uuid, auth.uid(), 'intrusa');
  raise exception 'FALLITO: l''estraneo ha creato una pratica';
exception when insufficient_privilege then raise notice 'ok  l''estraneo non può creare pratiche nello studio, anche conoscendone l''identificativo';
end $$;
do $$ begin
  perform bootstrap_firm('Studio pirata', 'estraneo@esempio.it');
  raise exception 'FALLITO: un utente ha chiamato bootstrap_firm';
exception when insufficient_privilege then raise notice 'ok  solo il servizio può creare lo studio';
end $$;
reset role;

-- il titolare toglie il collega dallo studio; non può togliere se stesso
select pg_temp.as_user(:A); set role authenticated;
delete from team_members where user_id = 'aaaaaaaa-0000-4000-8000-000000000001';
delete from team_members where user_id = 'bbbbbbbb-0000-4000-8000-000000000002';
reset role;
select pg_temp.check(exists (select 1 from team_members where user_id = :A), 'il titolare non può togliere se stesso');
select pg_temp.check(not exists (select 1 from team_members where user_id = :B), 'il titolare toglie il collega');
select pg_temp.as_user(:B); set role authenticated;
select pg_temp.check(not exists (select 1 from projects), 'chi è stato tolto non vede più le pratiche dello studio');
reset role;

-- il collega viene reinvitato: ha già un account, quindi entra con la funzione per utenti esistenti
select pg_temp.as_user(:A); set role authenticated;
insert into invitations (team_id, email, role, invited_by) values (my_team(), 'collega@studio-prova.it', 'admin', :A) returning id as reinv \gset
reset role;
do $$ begin
  set local role authenticated;
  perform accept_invitation_for_existing_user(gen_random_uuid());
  raise exception 'FALLITO: un utente ha chiamato la funzione riservata al servizio';
exception when insufficient_privilege then raise notice 'ok  solo il servizio può far entrare un utente esistente';
end $$;
set role service_role;
select pg_temp.check(accept_invitation_for_existing_user(:'reinv'), 'il collega reinvitato rientra con il nuovo ruolo');
select pg_temp.check(not accept_invitation_for_existing_user(:'reinv'), 'lo stesso invito non si usa due volte');
reset role;
select pg_temp.check((select role from team_members where user_id = :B) = 'admin', 'il collega ora è admin');

\echo 'Tutte le prove di accesso sono passate.'
