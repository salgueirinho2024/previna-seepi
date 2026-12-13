BEGIN;
ALTER TABLE "EpiAudit" ADD COLUMN IF NOT EXISTS previous text, ADD COLUMN IF NOT EXISTS mac text;
CREATE TABLE IF NOT EXISTS "LabTrial"(id text primary key, "empresaId" text not null, operador text not null, kind text not null, device text not null, result jsonb not null, invalid boolean not null default false, created timestamptz(3) not null default now());
CREATE INDEX IF NOT EXISTS "LabTrial_empresaId_created_idx" ON "LabTrial"("empresaId",created);
CREATE TABLE IF NOT EXISTS "AttemptBucket"(key text primary key,hits integer not null,expires timestamptz(3) not null);
COMMIT;
