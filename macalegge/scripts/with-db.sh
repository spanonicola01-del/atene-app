#!/usr/bin/env bash
# Esegue un comando con un Postgres 16 locale e temporaneo, già pronto come il progetto Supabase:
# migrazioni applicate, uno studio di prova con un utente (titolare) e una pratica condivisa.
# Esporta DATABASE_URL, MACALEGGE_LOCAL_USER (accettato solo con un database locale) ed E2E_PROJECT.
# Uso: bash scripts/with-db.sh <comando…>     es.  bash scripts/with-db.sh npx vitest run lib/db
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d)"
PORT="${PG_TEST_PORT:-55433}"
RUN=(); if [ "$(id -u)" = 0 ]; then RUN=(runuser -u postgres --); chown postgres "$DIR"; fi
cleanup() { "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

"${RUN[@]}" "$BIN/initdb" -D "$DIR/data" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=127.0.0.1" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h 127.0.0.1 -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -d postgres -c "create database app" >/dev/null
"${PSQL[@]}" -d app -f "$ROOT/supabase/tests/supabase-stub.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do "${PSQL[@]}" -d app -f "$f"; done

USER_ID="aaaaaaaa-0000-4000-8000-0000000000e2"
PROJECT_ID="22222222-0000-4000-8000-0000000000e2"
"${PSQL[@]}" -d app >/dev/null <<SQL
insert into auth.users (id, email, last_sign_in_at) values ('$USER_ID', 'prova@studio-prova.it', now());
select bootstrap_firm('Studio di prova', 'prova@studio-prova.it');
insert into projects (id, team_id, owner_id, name, practice_area, visibility)
  values ('$PROJECT_ID', (select id from teams), '$USER_ID', 'Pratica di prova', 'Locazioni', 'team');
SQL

export DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/app"
export MACALEGGE_LOCAL_USER="$USER_ID"
export E2E_PROJECT="$PROJECT_ID"
"$@"
