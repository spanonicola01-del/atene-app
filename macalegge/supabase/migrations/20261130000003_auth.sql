-- Ingresso nello studio: solo su invito. Si applica dopo …_rls.sql.
-- In Supabase la registrazione pubblica va disattivata (Authentication → Sign In / Providers → "Allow new users to sign up": off);
-- gli utenti nascono solo dall'invito che l'app manda con la chiave di servizio, oppure dal pannello per il primo titolare.

-- Alla nascita di un utente: profilo, e ingresso nello studio se c'è un invito aperto e non scaduto per la sua email.
-- Senza invito l'utente non entra in nessuno studio e, per le regole di accesso, non vede nulla.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv invitations%rowtype;
begin
  insert into profiles (id, full_name) values (new.id, nullif(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  for inv in
    select * from invitations
    where email = lower(new.email) and accepted_at is null and revoked_at is null and expires_at > now()
  loop
    insert into team_members (team_id, user_id, role) values (inv.team_id, new.id, inv.role)
    on conflict (team_id, user_id) do nothing;
    update invitations set accepted_at = now() where id = inv.id;
  end loop;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- Primo avvio: crea lo studio e ne fa titolare un utente già creato dal pannello di Supabase.
-- Solo per il ruolo di servizio (SQL editor o script), mai dall'app.
create or replace function bootstrap_firm(firm_name text, owner_email text) returns uuid
language plpgsql security definer set search_path = public as $$
declare uid uuid; tid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(owner_email);
  if uid is null then raise exception 'Nessun utente con email %: crealo prima dal pannello (Authentication → Users)', owner_email; end if;
  insert into profiles (id) values (uid) on conflict (id) do nothing;
  select id into tid from teams limit 1;   -- uso interno: un solo studio
  if tid is null then insert into teams (name) values (firm_name) returning id into tid; end if;
  insert into team_members (team_id, user_id, role) values (tid, uid, 'owner')
  on conflict (team_id, user_id) do update set role = 'owner';
  return tid;
end $$;
revoke all on function bootstrap_firm(text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function bootstrap_firm(text, text) from anon, authenticated'; end if;
end $$;

-- Elenco delle persone dello studio con la loro email (che sta in auth.users, non leggibile dall'app).
-- Solo per chi fa parte dello studio, e solo per il proprio studio.
-- last_sign_in_at vuoto = invitato ma non ha ancora fatto il primo accesso (Supabase crea l'utente all'invio dell'invito).
create or replace function team_directory()
  returns table (user_id uuid, email text, full_name text, role team_role, joined_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = public as $$
  select tm.user_id, u.email::text, p.full_name, tm.role, tm.created_at, u.last_sign_in_at
  from team_members tm
  join auth.users u on u.id = tm.user_id
  left join profiles p on p.id = tm.user_id
  where is_team_member(tm.team_id)
  order by tm.created_at
$$;

-- Gli amministratori tolgono le persone dallo studio, ma non se stessi
-- (così lo studio non resta mai senza chi lo gestisce).
create policy team_members_admin_delete on team_members for delete
  using (is_team_admin(team_id) and user_id <> auth.uid() and role <> 'owner');

-- Studio corrente dell'utente (uso interno: il primo, di fatto l'unico).
create or replace function my_team() returns uuid
language sql stable security definer set search_path = public as $$
  select team_id from team_members where user_id = auth.uid() order by created_at limit 1
$$;

-- Invito a una persona che ha già un account (per esempio tolta e poi reinvitata): Supabase non crea un utente
-- nuovo, quindi il trigger non scatta. L'app, dopo aver registrato l'invito come amministratore, chiama questa
-- funzione con la chiave di servizio. Fa entrare solo con un invito valido.
create or replace function accept_invitation_for_existing_user(invitation_id uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare inv invitations%rowtype; uid uuid;
begin
  select * into inv from invitations
  where id = invitation_id and accepted_at is null and revoked_at is null and expires_at > now();
  if not found then return false; end if;
  select id into uid from auth.users where lower(email) = inv.email;
  if uid is null then return false; end if;
  insert into profiles (id) values (uid) on conflict (id) do nothing;
  insert into team_members (team_id, user_id, role) values (inv.team_id, uid, inv.role)
  on conflict (team_id, user_id) do nothing;
  update invitations set accepted_at = now() where id = inv.id;
  return true;
end $$;
revoke all on function accept_invitation_for_existing_user(uuid) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function accept_invitation_for_existing_user(uuid) from anon, authenticated';
    execute 'grant execute on function accept_invitation_for_existing_user(uuid) to service_role';
    execute 'grant execute on function bootstrap_firm(text, text) to service_role';
  end if;
end $$;
