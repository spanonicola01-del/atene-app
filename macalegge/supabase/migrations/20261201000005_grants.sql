-- Permessi espliciti sulle tabelle. I progetti Supabase recenti non danno più in automatico i permessi
-- ai ruoli "authenticated" e "service_role" sulle tabelle create da SQL: senza questi, anche con le regole
-- di accesso (RLS) giuste, ogni lettura risponde "permission denied".
-- Chi vede quali righe lo decidono sempre le regole di accesso; qui si dà solo il diritto di provarci.
-- Nessun permesso al ruolo "anon": l'app non legge mai il database senza una persona collegata.

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

-- funzioni usate dalle regole di accesso e dall'app (non bootstrap_firm né accept_invitation_for_existing_user,
-- che restano solo del ruolo di servizio)
grant execute on function
  project_level(uuid), is_team_member(uuid), is_team_admin(uuid), is_chat_owner(uuid), is_chat_shared_with_me(uuid),
  draft_level(uuid), my_team(), team_directory()
to authenticated, service_role;

-- le tabelle che verranno create in futuro ricevono gli stessi permessi
alter default privileges in schema public grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to authenticated, service_role;
