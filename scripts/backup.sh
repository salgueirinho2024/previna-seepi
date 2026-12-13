#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${BACKUP_DATABASE_URL:?Conexão direta do banco de origem}"
: "${AGE_RECIPIENT:?Chave pública age}"
dest="epi-$(date -u +%Y%m%dT%H%M%SZ).dump.age"
test ! -e "$dest"
pg_dump --dbname="$BACKUP_DATABASE_URL" -Fc --no-owner --no-acl | age -r "$AGE_RECIPIENT" -o "$dest.part"
mv "$dest.part" "$dest"
sha256sum "$dest" >"$dest.sha256"
