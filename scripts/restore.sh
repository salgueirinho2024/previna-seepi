#!/usr/bin/env bash
set -euo pipefail
: "${RESTORE_EMPTY_URL:?Banco novo vazio}"
: "${AGE_IDENTITY_FILE:?Arquivo de chave privada age}"
test -n "${1:-}"
test "$RESTORE_EMPTY_URL" != "${DATABASE_URL:-}"
test "$RESTORE_EMPTY_URL" != "${BACKUP_DATABASE_URL:-}"
export PGDATABASE="$RESTORE_EMPTY_URL"
test "$(psql -d "$RESTORE_EMPTY_URL" -XAtc "select count(*) from pg_tables where schemaname='public'")" = 0
sha256sum --check "$1.sha256"
age -d -i "$AGE_IDENTITY_FILE" "$1" | pg_restore --exit-on-error --single-transaction --no-owner --no-acl -d "$RESTORE_EMPTY_URL"
