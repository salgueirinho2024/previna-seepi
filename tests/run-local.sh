#!/usr/bin/env bash
set -euo pipefail
# Exige um PostgreSQL descartável e vazio, acessível somente em loopback.
if [[ "${DATABASE_URL:-}" != postgresql://*@127.0.0.1:* ]]; then
  echo 'Defina DATABASE_URL para um PostgreSQL descartável em 127.0.0.1.' >&2
  exit 1
fi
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
