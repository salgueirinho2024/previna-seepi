#!/usr/bin/env bash
set -euo pipefail
[[ "$(node -p 'process.versions.node.split(".")[0]')" == 24 ]] || { echo 'Execute nvm install 24 e nvm use 24'; exit 1; }
export ONNXRUNTIME_NODE_INSTALL_CUDA=skip
# A validação local não usa as credenciais da implantação.
export DATABASE_URL=postgresql://local@127.0.0.1:1/sem_banco NEXTAUTH_URL=http://localhost:3000
export NEXTAUTH_SECRET=$(openssl rand -hex 32) EPI_SIGNATURE_SECRET=$(openssl rand -hex 32) EPI_AUDIT_KEY=$(openssl rand -hex 32)
export EPI_LOCAL_PAD_ENABLED=true EPI_LOCAL_PAD_SHA256=5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7
export EPI_PAD_V1SE_ENABLED=true EPI_PAD_V1SE_SHA256=6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa
npm ci --no-audit --no-fund
npm run lint
npm test
node scripts/monitor.cjs
npm run typecheck
npm run build
echo "Validação local concluída. Confira o diff antes do commit."
