#!/usr/bin/env bash
# Executar somente a partir de tests/run-local.sh com cluster local descartável.
set -euo pipefail
umask 077
[[ "${EPI_INTEGRATION_TEST:-}" == true && "$DATABASE_URL" == postgresql://*@127.0.0.1:*/postgres ]]
root=$PWD
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export AGE_IDENTITY_FILE="$work/key"
age-keygen -o "$AGE_IDENTITY_FILE"
export AGE_RECIPIENT=$(age-keygen -y "$AGE_IDENTITY_FILE")
export BACKUP_DATABASE_URL="$DATABASE_URL"
target="recuperacao_$(openssl rand -hex 6)"
export RESTORE_EMPTY_URL="${DATABASE_URL%/*}/$target"
psql -X -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -c "CREATE DATABASE $target"
cd "$work"
bash "$root/scripts/backup.sh"
file=$(ls epi-*.dump.age)
bash "$root/scripts/restore.sh" "$file"
check='SELECT id, "signatureDigest", "signatureSeal", encode(sha256(a.dados), '\''hex'\'') FROM "Entrega" e JOIN "EpiPdfOriginal" a ON e.id=a."entregaId" ORDER BY id; SELECT id,mac FROM "EpiAudit" ORDER BY id;'
psql -v ON_ERROR_STOP=1 -XAt -d "$DATABASE_URL" -c "$check" >before
psql -v ON_ERROR_STOP=1 -XAt -d "$RESTORE_EMPTY_URL" -c "$check" >after
test -s before
cmp before after
if bash "$root/scripts/restore.sh" "$file" >/dev/null 2>&1;then exit 1;fi
echo "Backup age, restauração, comparação dos hashes, selos e eventos e recusa de destino ocupado aprovados."
export RCLONE_CONFIG="$work/rclone.conf"
printf '[simulador]\ntype = local\n' > "$RCLONE_CONFIG"
export EPI_REMOTE="simulador:$work/destino"
mkdir -p "$work/destino/anchors"
bash "$root/scripts/backup-remoto.sh"
cd "$root"
export EPI_VAULT_ENABLED=true
export ALERT_URL=simulacao-local EPI_LAB_RETENTION_JSON='{}'
unset TSA_URL
test ! -e previous.json && test ! -e anchor.json || exit 1
bash scripts/independente.sh
sleep 1
ANCHOR_INIT=false bash scripts/independente.sh
test "$(ls "$work/destino/anchors/"*.json|wc -l)" -eq 2
rm -f previous.json
echo "Dois ciclos de ancoragem com rclone local aprovados."
files=("$work/destino/evidencias/"*.json.age)
test -f "${files[0]}"
node --import tsx scripts/abrir-cofre.ts "${files[0]}" "$work/restaurada"
node --import tsx scripts/conferir.ts "$work/restaurada/evidencia.json" "$work/restaurada/original.pdf"
echo x >> "${files[0]}"
if ANCHOR_INIT=false bash scripts/independente.sh >/dev/null 2>&1;then exit 1;fi
rm -f previous.json
echo "Alteração externa de comprovante detectada."
