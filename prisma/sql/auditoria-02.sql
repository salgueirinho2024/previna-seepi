BEGIN;
CREATE TABLE IF NOT EXISTS "EpiAudit" (
 id BIGSERIAL PRIMARY KEY, "empresaId" TEXT NOT NULL, "colaboradorId" TEXT NOT NULL,
 "entregaId" TEXT, operador TEXT, evento TEXT NOT NULL, tentativa TEXT,
 "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS "EpiAudit_empresaId_entregaId_id_idx" ON "EpiAudit"("empresaId","entregaId",id);
CREATE INDEX IF NOT EXISTS "EpiAudit_empresaId_colaboradorId_id_idx" ON "EpiAudit"("empresaId","colaboradorId",id);
CREATE OR REPLACE FUNCTION epi_audit_proteger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'Histórico de auditoria protegido';
END; $$;
DROP TRIGGER IF EXISTS epi_audit_guard ON "EpiAudit";
CREATE TRIGGER epi_audit_guard BEFORE UPDATE OR DELETE OR TRUNCATE ON "EpiAudit"
FOR EACH STATEMENT EXECUTE FUNCTION epi_audit_proteger();
COMMIT;
SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid='"EpiAudit"'::regclass AND tgname='epi_audit_guard';
