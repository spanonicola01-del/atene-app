-- Articoli dei codici nel database (testo vigente da Normattiva Open Data, CC BY 4.0): Costituzione, preleggi,
-- codice civile, codice di procedura civile. Servono alla ricerca per argomento nella fonte "Leggi e regolamenti".
-- Dati pubblici: li legge chi è collegato, li scrive solo il ruolo di servizio (aggiornamento dalle Impostazioni).

create table law_articles (
  id         text primary key,             -- "cc:1571", "cpc:183", "cost:41"
  code       text not null check (code in ('cost', 'preleggi', 'cc', 'cpc')),
  article    text not null,                -- "1571", "42bis"
  heading    text,                         -- rubrica
  path       text,                         -- "Libro quarto › Titolo III › Capo VI"
  text       text not null,
  url        text not null,                -- link permanente Normattiva
  nir_id     text not null,                -- id dell'articolo come lo legge l'app da Normattiva (evita doppie citazioni)
  vigenza    text,
  search     tsvector not null default ''::tsvector,
  updated_at timestamptz not null default now()
);
create index law_articles_search on law_articles using gin (search);
create index law_articles_code on law_articles (code);

alter table law_articles enable row level security;
create policy law_read on law_articles for select to authenticated using (true);
revoke insert, update, delete on law_articles from authenticated;
grant select on law_articles to authenticated;
grant all on law_articles to service_role;
