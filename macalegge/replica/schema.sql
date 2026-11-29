-- Schema v1 — rifacimento clean-room delle funzioni di ricerca, revisione e stesura.
-- Postgres 15+ su Supabase. Accesso: Row Level Security su ogni tabella (vedi fondo file).
-- Convenzioni: id uuid, created_at/updated_at timestamptz in UTC, owner su tutto ciò che appartiene a un utente.

create extension if not exists pgcrypto;
create extension if not exists vector;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------- enums
create type team_role        as enum ('owner', 'admin', 'member');
create type access_level     as enum ('view', 'edit', 'full');
create type visibility       as enum ('private', 'team');
create type folder_kind      as enum ('user', 'reviews', 'chat_uploads', 'drafts');
create type doc_status       as enum ('uploaded', 'processing', 'ready', 'failed');
create type msg_role         as enum ('user', 'assistant');
create type msg_mode         as enum ('standard', 'deep', 'fast');
create type msg_status       as enum ('queued', 'streaming', 'done', 'failed', 'stopped');
create type source_kind      as enum ('document', 'public_law', 'eu_law', 'case_law', 'web', 'review');
create type court_kind       as enum ('cassazione_civile', 'cassazione_penale', 'tar', 'consiglio_di_stato', 'cgars', 'corte_costituzionale',
                                      'coni_collegio_garanzia', 'giustizia_federale');  -- giustizia_federale: organi delle federazioni (seat = "FIGC – Corte Federale d'Appello")
create type topic_mode       as enum ('rules', 'auto');
create type position_kind    as enum ('starting', 'fallback', 'not_acceptable');
create type run_status       as enum ('pending', 'running', 'done', 'failed');
create type risk_level       as enum ('none', 'medium', 'high', 'not_verifiable', 'not_found', 'pending');
create type rule_outcome     as enum ('met', 'not_met', 'detected', 'not_detected', 'not_verifiable', 'pending');
create type publish_state    as enum ('not_published', 'unpublished_changes', 'published');

-- updated_at automatico
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------------------------------------------------------------- studio e utenti
-- Uso interno di un solo studio: una riga in `teams`, si entra solo su invito.
create table teams (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table profiles (                       -- 1:1 con auth.users
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  writing_style text check (length(writing_style) <= 4000),
  default_mode msg_mode not null default 'standard',
  chat_history_enabled boolean not null default true,
  active_project_id uuid,                     -- FK aggiunta dopo projects
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table team_members (
  team_id     uuid not null references teams(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  role        team_role not null default 'member',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index on team_members (user_id);

create table invitations (                    -- registrazione pubblica disattivata: si entra solo da qui
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  email       text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        team_role not null default 'member',
  invited_by  uuid not null references profiles(id) on delete restrict,
  expires_at  timestamptz not null default now() + interval '7 days',
  accepted_at timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- un solo invito aperto per email
create unique index invitations_one_open on invitations (team_id, email) where accepted_at is null and revoked_at is null;
create index on invitations (invited_by);

-- ---------------------------------------------------------------- progetti (pratiche)
create table projects (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  owner_id    uuid not null references profiles(id) on delete restrict,
  name        text not null check (length(name) between 1 and 200),
  practice_area text,
  tags        text[] not null default '{}',
  visibility  visibility not null default 'private',
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on projects (team_id, archived_at, updated_at desc);
create index on projects (owner_id);
alter table profiles add constraint profiles_active_project_fk
  foreign key (active_project_id) references projects(id) on delete set null;
create index on profiles (active_project_id);

create table project_members (                -- condivisione esplicita oltre a visibility
  project_id  uuid not null references projects(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  level       access_level not null default 'view',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index on project_members (user_id);

-- ---------------------------------------------------------------- file
create table folders (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  parent_id   uuid references folders(id) on delete cascade,
  kind        folder_kind not null default 'user',
  name        text not null check (length(name) between 1 and 200),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on folders (project_id, parent_id);
create unique index folders_one_system_kind on folders (project_id, kind) where kind <> 'user';

create table documents (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  folder_id   uuid references folders(id) on delete set null,
  owner_id    uuid not null references profiles(id) on delete restrict,
  name        text not null check (length(name) between 1 and 255),
  mime_type   text not null check (mime_type in (
                'application/pdf',
                'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'text/plain')),
  size_bytes  bigint not null check (size_bytes between 1 and 52428800),   -- 50 MB
  storage_path text not null unique,
  status      doc_status not null default 'uploaded',
  error       text,
  page_count  int,
  content_hash text,                          -- sha256, evita doppie elaborazioni
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on documents (project_id, folder_id);
create index on documents (owner_id);
create index on documents (status) where status in ('uploaded','processing');

create table document_chunks (                -- unità citabile: un passaggio con la sua pagina
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references documents(id) on delete cascade,
  ordinal     int not null,
  page        int not null check (page >= 1),
  char_start  int not null,                   -- offset nel testo estratto del documento
  char_end    int not null check (char_end > char_start),
  text        text not null,
  tsv         tsvector generated always as (to_tsvector('italian', text)) stored,
  embedding   vector(1024),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (document_id, ordinal)
);
create index on document_chunks using gin (tsv);
create index on document_chunks using hnsw (embedding vector_cosine_ops);

-- ---------------------------------------------------------------- chat
create table chats (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  owner_id    uuid not null references profiles(id) on delete cascade,
  title       text not null default 'Nuova chat' check (length(title) <= 200),
  practice_area text,
  tags        text[] not null default '{}',
  temporary   boolean not null default false,
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on chats (project_id, archived_at, updated_at desc);
create index on chats (owner_id);

create table chat_shares (
  chat_id     uuid not null references chats(id) on delete cascade,
  user_id     uuid not null references profiles(id) on delete cascade,
  level       access_level not null default 'view',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (chat_id, user_id)
);
create index on chat_shares (user_id);

create table messages (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references chats(id) on delete cascade,
  role        msg_role not null,
  mode        msg_mode,
  status      msg_status not null default 'done',
  content     text not null default '',
  steps       jsonb not null default '[]',    -- traccia di ricerca (query, fonti interrogate)
  research    jsonb,                          -- giurisdizioni e fonti attive al momento dell'invio
  attachments uuid[] not null default '{}',   -- documents.id allegati
  idempotency_key text,                       -- doppio clic su invio
  error       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (chat_id, idempotency_key)
);
create index on messages (chat_id, created_at);
create index on messages using gin (to_tsvector('italian', content));

create table citations (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references messages(id) on delete cascade,
  number      int not null check (number >= 1),   -- ordine di lettura nella risposta
  used        boolean not null default true,      -- false = "trovata, anche rilevante"
  kind        source_kind not null,
  chunk_id    uuid references document_chunks(id) on delete set null,
  review_run_id uuid,                             -- FK aggiunta dopo review_runs
  case_decision_id uuid,                          -- FK aggiunta dopo case_decisions
  url         text,
  title       text not null,
  passage     text not null,                      -- testo esatto su cui si basa la risposta
  answer_char_start int,                          -- intervallo della risposta coperto
  answer_char_end   int,
  valid_from  date,                               -- versioni archiviate di norme
  valid_to    date,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (message_id, number, used),
  check (kind <> 'document' or chunk_id is not null),
  check (kind not in ('public_law','eu_law','case_law','web') or url is not null)
);
create index on citations (message_id);
create index on citations (chunk_id);

create table research_prefs (                 -- persiste tra chat e progetti
  user_id     uuid primary key references profiles(id) on delete cascade,
  enabled     boolean not null default false,
  jurisdictions text[] not null default '{IT,EU}',
  sources     text[] not null default '{normattiva,eurlex,cassazione,giustizia_amministrativa,corte_costituzionale,giustizia_sportiva}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------- giurisprudenza pubblica
-- Indice delle decisioni, non una copia delle banche dati: per TAR e Consiglio di Stato i dati
-- arrivano da OpenGA (CC BY 4.0, solo metadati); il testo integrale si legge alla fonte su richiesta.
-- Corte costituzionale: open data con testo integrale e massime (CC BY-SA 3.0).
create table case_decisions (
  id          uuid primary key default gen_random_uuid(),
  court       court_kind not null,
  seat        text not null,                  -- es. "TAR TOSCANA - FIRENZE", "Sezione Lavoro"
  section     text,
  decision_type text not null,                -- sentenza, ordinanza, decreto
  number      text not null,                  -- numero del provvedimento come pubblicato
  year        int not null check (year between 1900 and 2100),
  published_on date,
  appeal_number text,                         -- numero di ricorso (TAR/CdS) o R.G. (Cassazione)
  subject     text,                           -- oggetto del ricorso
  outcome     text,                           -- esito come pubblicato
  source_url  text,                           -- pagina ufficiale della decisione
  dataset     text not null,                  -- provenienza (es. "openga:tar-toscana-sentenze")
  full_text   text,                           -- solo se letto alla fonte e i termini lo consentono
  full_text_fetched_at timestamptz,
  tsv         tsvector generated always as
                (to_tsvector('italian', coalesce(subject,'') || ' ' || coalesce(outcome,'') || ' ' || coalesce(full_text,''))) stored,
  embedding   vector(1024),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (court, seat, decision_type, number, year)
);
create index on case_decisions using gin (tsv);
create index on case_decisions using hnsw (embedding vector_cosine_ops);
create index on case_decisions (court, published_on desc);
create index on case_decisions (appeal_number);

create table case_headnotes (               -- massime (Corte costituzionale: open data con testo)
  id          uuid primary key default gen_random_uuid(),
  decision_id uuid not null references case_decisions(id) on delete cascade,
  number      text not null,                  -- numero della massima come pubblicato
  text        text not null,
  tsv         tsvector generated always as (to_tsvector('italian', text)) stored,
  embedding   vector(1024),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (decision_id, number)
);
create index on case_headnotes using gin (tsv);
create index on case_headnotes using hnsw (embedding vector_cosine_ops);

alter table citations add constraint citations_case_fk
  foreign key (case_decision_id) references case_decisions(id) on delete set null;
create index on citations (case_decision_id);

-- ---------------------------------------------------------------- playbook
create table playbooks (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  owner_id    uuid not null references profiles(id) on delete restrict,
  name        text not null check (length(name) between 1 and 200),
  description text,
  practice_area text,
  tags        text[] not null default '{}',
  language    text not null default 'it' check (language ~ '^[a-z]{2}$'),
  visibility  visibility not null default 'private',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on playbooks (team_id, visibility);
create index on playbooks (owner_id);

create table topics (
  id          uuid primary key default gen_random_uuid(),
  playbook_id uuid not null references playbooks(id) on delete cascade,
  ordinal     int not null,
  name        text not null check (length(name) between 1 and 200),
  mode        topic_mode not null default 'rules',
  auto_question text,
  auto_sources text[] not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (playbook_id, ordinal) deferrable initially deferred,
  check (mode <> 'auto' or auto_question is not null)
);

create table positions (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references topics(id) on delete cascade,
  kind        position_kind not null,
  ordinal     int not null,
  ideal_language text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (topic_id, ordinal) deferrable initially deferred,
  check (kind <> 'not_acceptable' or ideal_language is null)
);
create index on positions (topic_id);
-- esattamente una posizione di partenza e una non accettabile per topic
create unique index positions_one_starting on positions (topic_id) where kind = 'starting';
create unique index positions_one_not_acceptable on positions (topic_id) where kind = 'not_acceptable';

create table rules (
  id          uuid primary key default gen_random_uuid(),
  position_id uuid not null references positions(id) on delete cascade,
  ordinal     int not null,
  text        text not null check (length(text) between 1 and 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (position_id, ordinal) deferrable initially deferred
);

-- ---------------------------------------------------------------- review
create table review_runs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  playbook_id uuid references playbooks(id) on delete set null,
  playbook_snapshot jsonb not null,           -- il playbook com'era al lancio: gli esiti non cambiano se lo si modifica
  author_id   uuid not null references profiles(id) on delete restrict,
  chat_id     uuid references chats(id) on delete set null,   -- se lanciata dalla chat
  status      run_status not null default 'pending',
  error       text,
  started_at  timestamptz,
  finished_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on review_runs (project_id, created_at desc);
create index on review_runs (playbook_id);
create index on review_runs (author_id);
create index on review_runs (chat_id);
create index on review_runs (status) where status in ('pending','running');
alter table citations add constraint citations_review_fk
  foreign key (review_run_id) references review_runs(id) on delete set null;
create index on citations (review_run_id);

create table review_run_documents (
  run_id      uuid not null references review_runs(id) on delete cascade,
  document_id uuid not null references documents(id) on delete cascade,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (run_id, document_id)
);
create index on review_run_documents (document_id);

create table topic_results (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references review_runs(id) on delete cascade,
  topic_key   uuid not null,                  -- id del topic nello snapshot
  risk        risk_level not null default 'pending',
  reasoning   text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (run_id, topic_key)
);

create table rule_results (
  id          uuid primary key default gen_random_uuid(),
  run_id      uuid not null references review_runs(id) on delete cascade,
  topic_key   uuid not null,
  position_key uuid not null,
  rule_key    uuid not null,
  outcome     rule_outcome not null default 'pending',
  reasoning   text,
  cited_chunks uuid[] not null default '{}',  -- document_chunks.id
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (run_id, rule_key)
);
create index on rule_results (run_id, topic_key);

-- ---------------------------------------------------------------- stesura
create table drafting_templates (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references teams(id) on delete cascade,
  owner_id    uuid not null references profiles(id) on delete restrict,
  name        text not null,
  storage_path text not null unique,          -- .docx di partenza
  theme       jsonb not null default '{}',    -- stili, colori, margini estratti
  visibility  visibility not null default 'private',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on drafting_templates (team_id, visibility);
create index on drafting_templates (owner_id);

create table drafts (                         -- una bozza è un documento .docx con versioni
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null unique references documents(id) on delete cascade,
  template_id uuid references drafting_templates(id) on delete set null,
  publish     publish_state not null default 'not_published',
  published_version int,
  lock_holder uuid references profiles(id) on delete set null,   -- un editor alla volta
  lock_expires_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on drafts (template_id);
create index on drafts (lock_holder);

create table draft_versions (
  id          uuid primary key default gen_random_uuid(),
  draft_id    uuid not null references drafts(id) on delete cascade,
  number      int not null,
  label       text check (label in ('starting_point','before_ai','manual','autosave','restored')),
  author_id   uuid references profiles(id) on delete set null,
  content     jsonb not null,                 -- documento ProseMirror
  docx_path   text,                           -- generato su richiesta
  pinned      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (draft_id, number)
);
create index on draft_versions (author_id);

create table stars (
  user_id     uuid not null references profiles(id) on delete cascade,
  resource_type text not null check (resource_type in ('project','chat','playbook','drafting_template','draft')),
  resource_id uuid not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (user_id, resource_type, resource_id)
);

create table notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references profiles(id) on delete cascade,
  kind        text not null check (kind in ('chat_done','review_done','shared','document_failed')),
  payload     jsonb not null default '{}',
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on notifications (user_id, read_at, created_at desc);

create table device_tokens (                -- token push dell'app mobile
  token       text primary key,               -- ExponentPushToken[...]
  user_id     uuid not null references profiles(id) on delete cascade,
  platform    text not null check (platform in ('ios','android')),
  last_seen_at timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index on device_tokens (user_id);

-- triggers updated_at
do $$ declare t text; begin
  for t in select table_name from information_schema.columns
           where table_schema = 'public' and column_name = 'updated_at' loop
    execute format('create trigger %I_touch before update on %I for each row execute function touch_updated_at()', t, t);
  end loop;
end $$;

-- Le regole di accesso (Row Level Security) sono in schema-rls.sql: caricarlo subito dopo questo file.
