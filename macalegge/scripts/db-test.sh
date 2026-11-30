#!/usr/bin/env bash
# Applica le migrazioni di supabase/migrations a un Postgres 16 locale e temporaneo, poi esegue le prove di accesso.
# Non tocca nessun progetto Supabase. Uso: npm run db:test   (serve Postgres 16 con pgvector installato)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
DIR="$(mktemp -d)"
PORT="${PG_TEST_PORT:-55432}"
# initdb non parte come root: in quel caso si usa l'utente postgres
RUN=(); if [ "$(id -u)" = 0 ]; then RUN=(runuser -u postgres --); chown postgres "$DIR"; fi
cleanup() { "${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$DIR"; }
trap cleanup EXIT

"${RUN[@]}" "$BIN/initdb" -D "$DIR/data" -U postgres --auth=trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${RUN[@]}" "$BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR -c listen_addresses=''" -l "$DIR/log" -w start >/dev/null
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
DB=(psql -h "$DIR" -p "$PORT" -U postgres -d prova -v ON_ERROR_STOP=1 -q -X)

# un database nuovo per ogni file di prove, con le migrazioni applicate da zero
fresh() {
  "${PSQL[@]}" -c "set client_min_messages = warning" -c "drop database if exists prova" -c "create database prova" >/dev/null
  "${DB[@]}" -f "$ROOT/supabase/tests/supabase-stub.sql"
  for f in "$ROOT"/supabase/migrations/*.sql; do "${DB[@]}" -f "$f"; done
}
for f in "$ROOT"/supabase/migrations/*.sql; do echo "migrazione: $(basename "$f")"; done
for t in "$ROOT"/supabase/tests/*.test.sql; do
  echo "== $(basename "$t")"
  fresh
  "${DB[@]}" -o /dev/null -f "$t" 2>&1 | sed 's/^psql:[^ ]* NOTICE:  /  /'
done
