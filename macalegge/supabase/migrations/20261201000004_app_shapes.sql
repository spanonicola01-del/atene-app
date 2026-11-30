-- Allinea alcune tabelle al modo in cui l'app è stata costruita, e aggiunge i permessi che mancavano.
-- Si applica dopo …_auth.sql, su un database senza dati in queste tabelle (le tabelle tolte erano vuote).
--
-- Scelte:
-- - Le citazioni di una risposta e gli esiti di una Review sono una fotografia del momento (testo citato compreso):
--   restano uguali anche se il documento o il playbook cambiano dopo. Si salvano in jsonb sulla riga che li possiede.
-- - Il playbook è un albero che si salva sempre intero (con controllo delle modifiche concorrenti): jsonb validato dall'app.
-- - Le bozze hanno nome e versioni proprie; pubblicarle crea un documento di testo leggibile dalla chat.

-- ---------------------------------------------------------------- testo estratto per pagina (visualizzatore)
create table document_pages (
  document_id uuid not null references documents(id) on delete cascade,
  page        int not null check (page >= 1),
  text        text not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (document_id, page)
);
create trigger document_pages_touch before update on document_pages for each row execute function touch_updated_at();
alter table document_pages enable row level security;
create policy page_read on document_pages for select using (
  exists (select 1 from documents d where d.id = document_id and project_level(d.project_id) is not null));

-- ---------------------------------------------------------------- chat: citazioni sulla risposta
drop table citations;
drop type source_kind;
alter table messages
  add column grounded  boolean not null default true,
  add column citations jsonb   not null default '[]' check (jsonb_typeof(citations) = 'array');
-- la risposta dell'assistente la scrive il server con la sessione di chi ha fatto la domanda
drop policy msg_insert on messages;
create policy msg_insert on messages for insert with check (
  exists (select 1 from chats c where c.id = chat_id and c.owner_id = auth.uid()));

-- ---------------------------------------------------------------- playbook: albero dei temi
drop table rules;
drop table positions;
drop table topics;
drop type topic_mode;
drop type position_kind;
alter table playbooks
  add column topics jsonb not null default '[]' check (jsonb_typeof(topics) = 'array'),
  alter column visibility set default 'team';   -- i playbook sono modelli dello studio; li modifica solo chi li ha creati

-- ---------------------------------------------------------------- review: esiti sulla riga dell'esecuzione
drop table rule_results;
drop table topic_results;
drop table review_run_documents;
alter table review_runs
  add column document_ids uuid[] not null default '{}',
  add column judge   text  not null default 'extractive' check (judge in ('extractive','claude','gemini','github')),
  add column results jsonb not null default '[]' check (jsonb_typeof(results) = 'array');
-- chi vede la pratica può lanciare una Review; gli esiti li scrive il lavoro in background (ruolo di servizio)
create policy run_insert on review_runs for insert with check (
  author_id = auth.uid() and project_level(project_id) is not null);

-- ---------------------------------------------------------------- stesura: bozze e versioni
drop table draft_versions;
drop table drafts;
drop type publish_state;
create table drafts (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  owner_id    uuid not null references profiles(id) on delete restrict,
  template_id uuid references drafting_templates(id) on delete set null,
  name        text not null check (length(name) between 1 and 200),
  current_version   int not null default 1,
  published_version int,
  published_document_id uuid references documents(id) on delete set null,  -- testo pubblicato, leggibile dalla chat
  lock_session    uuid,          -- la scheda dell'editor che sta modificando (una persona può averne due aperte)
  lock_expires_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on drafts (project_id, updated_at desc);
create index on drafts (owner_id);
create index on drafts (template_id);
create index on drafts (published_document_id);
-- niente trigger su updated_at: lo imposta l'app solo quando il contenuto cambia (rinnovare il blocco dell'editor non conta)

create table draft_versions (
  draft_id    uuid not null references drafts(id) on delete cascade,
  number      int not null check (number >= 1),
  label       text not null check (label in ('starting_point','manual','autosave','restored','before_restore')),
  author_id   uuid references profiles(id) on delete set null,
  html        text not null,
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (draft_id, number)
);
create index on draft_versions (author_id);
create trigger draft_versions_touch before update on draft_versions for each row execute function touch_updated_at();

alter table drafts enable row level security;
alter table draft_versions enable row level security;
create policy draft_read  on drafts for select using (project_level(project_id) is not null);
create policy draft_ins   on drafts for insert with check (owner_id = auth.uid() and project_level(project_id) in ('edit','full'));
create policy draft_upd   on drafts for update using (project_level(project_id) in ('edit','full'))
                                            with check (project_level(project_id) in ('edit','full'));
create policy draft_del   on drafts for delete using (project_level(project_id) = 'full');
create or replace function draft_level(d uuid) returns access_level
language sql stable security definer set search_path = public as $$
  select project_level(project_id) from drafts where id = d
$$;
create policy dv_read  on draft_versions for select using (draft_level(draft_id) is not null);
create policy dv_write on draft_versions for all using (draft_level(draft_id) in ('edit','full'))
                                           with check (draft_level(draft_id) in ('edit','full'));

-- ---------------------------------------------------------------- archivio dei file (solo su Supabase)
-- Cartella privata: nessuna regola per gli utenti, quindi ci accede solo il server con la chiave segreta,
-- dopo aver verificato con le regole del database che la persona può vedere quel documento.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('documents', 'documents', false, 52428800, array[
      'application/pdf', 'text/plain',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
    on conflict (id) do nothing;
  end if;
end $$;
