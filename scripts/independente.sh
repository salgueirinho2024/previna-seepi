#!/usr/bin/env bash
set -euo pipefail
umask 077
: "${EPI_REMOTE:?Destino rclone exclusivo do ambiente}"
: "${ANCHOR_SECRET:?Segredo exclusivo do verificador}"
: "${ALERT_URL:?Canal de monitoramento}"

[[ "$EPI_REMOTE" == *:* && "$EPI_REMOTE" != /* ]]
prefix="${EPI_REMOTE%/}"
stamp=$(date -u +%Y%m%dT%H%M%SZ)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$PWD"
node scripts/monitor.cjs
node --import tsx scripts/retencao.ts
rclone lsf "$prefix/anchors" --files-only --include '*.json' >"$work/list"
latest=$(LC_ALL=C sort "$work/list" | tail -1)
if [[ -n "$latest" ]];then
 [[ "$latest" =~ ^[0-9]{8}T[0-9]{6}Z.json$ ]]
 rclone copyto "$prefix/anchors/$latest" previous.json
 node --import tsx scripts/controle.ts previous.json
else
 node --import tsx scripts/controle.ts
fi
mv anchor.json "$work/$stamp.json"
cd "$work"
if [[ -n "${TSA_URL:-}" ]];then
 [[ "$TSA_URL" == https://* ]]
 openssl ts -query -data "$stamp.json" -sha256 -cert -out request.tsq
 curl -fsS --max-time 30 -H 'Content-Type: application/timestamp-query' --data-binary @request.tsq "$TSA_URL" -o "$stamp.tsr"
 openssl ts -verify -queryfile request.tsq -in "$stamp.tsr" -CAfile "${TSA_CA_FILE:?Cadeia confiável}"
 rclone copyto --immutable "$stamp.tsr" "$prefix/anchors/$stamp.tsr"
fi
rclone copyto --immutable "$stamp.json" "$prefix/anchors/$stamp.json"
