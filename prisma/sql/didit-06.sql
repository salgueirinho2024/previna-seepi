BEGIN;
SET LOCAL search_path TO public;
CREATE TABLE IF NOT EXISTS "DiditAttempt" (
 id TEXT PRIMARY KEY, "empresaId" TEXT NOT NULL, "colaboradorId" TEXT NOT NULL, "entregaId" TEXT,
 operador TEXT NOT NULL, workflow TEXT NOT NULL, reference TEXT NOT NULL,
 challenge TEXT NOT NULL UNIQUE, review TEXT NOT NULL, "sessionId" TEXT UNIQUE,
 estado TEXT NOT NULL, inicio TIMESTAMPTZ(3) NOT NULL, fim TIMESTAMPTZ(3)
);
CREATE INDEX IF NOT EXISTS "DiditAttempt_empresaId_colaboradorId_estado_idx" ON "DiditAttempt"("empresaId","colaboradorId",estado);
CREATE UNIQUE INDEX IF NOT EXISTS didit_unico ON "DiditAttempt"("empresaId","colaboradorId",estado) WHERE estado IN ('ATIVA','VINCULADA');
COMMIT;
