BEGIN;
SET LOCAL search_path TO public;
DO $$ BEGIN IF to_regclass('public."Entrega"') IS NULL OR to_regclass('public."Colaborador"') IS NULL THEN RAISE EXCEPTION 'Confira a base do Previna-se EPI'; END IF; END; $$;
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
SET search_path TO public;
-- Somente leitura. Conferir na mesma branch, base, esquema e função usados pela Vercel.
WITH alvo AS (SELECT to_regclass('"EpiAudit"') AS tab),
seq AS (SELECT tab, CASE WHEN tab IS NOT NULL THEN pg_get_serial_sequence(tab::text,'id') END AS nome
FROM alvo WHERE tab IS NULL OR EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=tab AND attname='id' AND NOT attisdropped))
SELECT current_database() AS banco, current_schema() AS esquema, current_user AS usuario,
 tab IS NOT NULL AS tabela_encontrada,
 has_table_privilege(tab,'SELECT') AS leitura, has_table_privilege(tab,'INSERT') AS insercao,
 has_sequence_privilege(nome,'USAGE') AS uso_sequencia,
 EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid=tab AND tgname='epi_audit_guard' AND tgenabled IN ('O','A')) AS protecao,
 (SELECT string_agg(attname::text,', ' ORDER BY attnum) FROM pg_attribute WHERE attrelid=tab AND attnum>0 AND NOT attisdropped) AS colunas
FROM seq;
RESET search_path;
