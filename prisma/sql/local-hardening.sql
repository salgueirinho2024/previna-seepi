ALTER TABLE "Colaborador" ADD COLUMN IF NOT EXISTS "localFailures" integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS "localLockedUntil" timestamp(3);
ALTER TABLE "EpiAudit" ADD COLUMN IF NOT EXISTS "motivo" text;
