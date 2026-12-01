-- Archivio della giurisprudenza pubblica nel database (prima stava solo in un file sul disco del server).
-- Le tabelle della migrazione 1 non sono mai state usate dall'app (forma diversa, colonne per ricerche future
-- che occupano spazio): si ricreano con la stessa forma dell'archivio locale. Sono vuote, nessun dato si perde.
-- Dati pubblici, uguali per tutti gli studi: li legge chi è collegato, li scrive solo il ruolo di servizio.

drop table if exists case_headnotes;
drop table if exists case_decisions cascade;

create table case_decisions (
  id            text primary key,              -- es. "corte_costituzionale:2025:1", "tar:TAR Lazio - Roma:2026:5"
  court         court_kind not null,
  seat          text not null,
  section       text,
  decision_type text not null,
  number        text not null,
  year          int not null check (year between 1900 and 2100),
  published_on  date,
  appeal_number text,
  subject       text,
  outcome       text,
  source_url    text,
  dataset       text not null,
  full_text     text,                           -- solo se pubblicato come dato aperto (Corte costituzionale)
  ecli          text,
  search        tsvector not null default ''::tsvector, -- parole ridotte alla radice dall'app (come l'archivio locale)
  updated_at    timestamptz not null default now()
);
create index case_decisions_search on case_decisions using gin (search);
create index case_decisions_recent on case_decisions (court, published_on desc);

create table case_headnotes (                   -- massime ufficiali (Corte costituzionale)
  decision_id text not null references case_decisions(id) on delete cascade,
  number      text not null,
  title       text,
  text        text not null,
  primary key (decision_id, number)
);

create table case_sync_log (                    -- aggiornamenti dell'archivio, per la pagina Impostazioni
  id          bigint generated always as identity primary key,
  source      text not null,
  started_at  timestamptz not null,
  finished_at timestamptz,
  added       int not null default 0,
  note        text not null default ''
);

alter table case_decisions enable row level security;
alter table case_headnotes enable row level security;
alter table case_sync_log  enable row level security;
create policy case_read     on case_decisions for select to authenticated using (true);
create policy headnote_read on case_headnotes for select to authenticated using (true);
create policy sync_read     on case_sync_log  for select to authenticated using (true);

-- chi è collegato legge soltanto; scrive il ruolo di servizio (aggiornamento avviato da un amministratore)
revoke insert, update, delete on case_decisions, case_headnotes, case_sync_log from authenticated;
grant select on case_decisions, case_headnotes, case_sync_log to authenticated;
grant all on case_decisions, case_headnotes, case_sync_log to service_role;
grant usage, select on sequence case_sync_log_id_seq to service_role;
