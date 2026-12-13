#!/usr/bin/env bash
set -euo pipefail
# Exige um PostgreSQL descartável e vazio, acessível somente em loopback.
if [[ "${DATABASE_URL:-}" != postgresql://*@127.0.0.1:* ]]; then
  echo 'Defina DATABASE_URL para um PostgreSQL descartável em 127.0.0.1.' >&2
  exit 1
fi
export EPI_PAD_V1SE_ENABLED=true EPI_PAD_V1SE_SHA256=6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa
export EPI_MONITOR_TOKEN=$(openssl rand -hex 32)
export EPI_INTEGRATION_TEST=true EPI_LOCAL_EMPRESA_ID=teste-local EPI_BIOMETRIC_LAB_ENABLED=true
export NEXTAUTH_URL=http://127.0.0.1:3345 NEXTAUTH_SECRET=synthetic-integration-nextauth-secret-only
export EPI_SIGNATURE_SECRET=synthetic-integration-signature-secret-only EPI_AUDIT_KEY=$(openssl rand -hex 32)
export EPI_LOCAL_STORAGE_KEY=$(openssl rand -hex 32) EPI_LOCAL_PAD_ENABLED=true EPI_LOCAL_PAD_SHA256=5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7
npx prisma db push --skip-generate
npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/faceio.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/proteger-assinaturas.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/auditoria-02.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/sql/protecao-04.sql
npx prisma db execute --schema prisma/schema.prisma --file prisma/migrations/20261213_integridade/migration.sql
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3345 &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null || true' EXIT
for attempt in {1..40}; do
  if curl --silent --fail "$NEXTAUTH_URL/login" -o /dev/null; then break; fi
  if [[ "$attempt" == 40 ]]; then echo "Servidor Next indisponível." >&2; exit 1; fi
  sleep 0.25
done
npm run test:integration
NEXTAUTH_URL=https://example.invalid node --import tsx scripts/prontidao.ts
(private_dir=$(mktemp -d); export HOME="$private_dir"; trap 'rm -rf "$private_dir"' EXIT; EPI_ADMIN_TOTP_JSON="{}" CI="" VERCEL="" node --import tsx scripts/preparar-2fa.ts --primeiro-acesso; test "$(stat -c %a "$HOME"/epi-privado-*/vercel.json)" = 600)
id_teste=$(node -e 'const p=new(require("@prisma/client").PrismaClient)();p.epiPdfOriginal.findFirstOrThrow().then(a=>console.log(a.entregaId)).finally(()=>p.$disconnect())')
node --import tsx scripts/verificar-banco.ts "$id_teste"
node --import tsx --test tests/totp.integration.cjs
export ANCHOR_SECRET=$(openssl rand -hex 32)
export ANCHOR_INIT=true
tmp_anchor=$(mktemp -d)
root="$PWD"
(
 cd "$tmp_anchor"
 node --import "$root/node_modules/tsx/dist/loader.mjs" "$root/scripts/controle.ts"
 mv anchor.json previous.json
 node --import "$root/node_modules/tsx/dist/loader.mjs" "$root/scripts/controle.ts" previous.json
 echo x >>previous.json
 if node --import "$root/node_modules/tsx/dist/loader.mjs" "$root/scripts/controle.ts" previous.json >/dev/null 2>&1;then exit 1;fi
 echo "Âncora alterada recusada."
)
node --import tsx scripts/retencao.ts
if [[ "${TEST_RESTORE:-}" == true ]];then bash tests/recuperacao.sh;fi
