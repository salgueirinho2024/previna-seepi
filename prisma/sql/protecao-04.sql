-- Aplicar depois de faceio.sql. Faça a homologação em uma branch de teste.
BEGIN;
SET LOCAL search_path TO public;
CREATE OR REPLACE FUNCTION proteger_entrega_assinada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.assinado OR OLD."signaturePayload" IS NOT NULL OR (TG_OP='DELETE' AND EXISTS(SELECT 1 FROM "FichaEpiAssinada" WHERE "entregaId"=OLD.id)) THEN
  RAISE EXCEPTION 'Entrega protegida: alteração ou exclusão bloqueada';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS proteger_entrega_assinada ON "Entrega";
CREATE TRIGGER proteger_entrega_assinada BEFORE UPDATE OR DELETE ON "Entrega" FOR EACH ROW EXECUTE FUNCTION proteger_entrega_assinada();

-- Serializa mudanças de itens com a assinatura da entrega.
CREATE OR REPLACE FUNCTION proteger_itens_assinados() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id text; protected boolean;
BEGIN
 FOR parent_id IN SELECT DISTINCT x FROM unnest(ARRAY[CASE WHEN TG_OP <> 'INSERT' THEN OLD."entregaId" END, CASE WHEN TG_OP <> 'DELETE' THEN NEW."entregaId" END]) AS t(x) WHERE x IS NOT NULL ORDER BY x LOOP
  SELECT (assinado OR "signaturePayload" IS NOT NULL OR EXISTS(SELECT 1 FROM "FichaEpiAssinada" WHERE "entregaId"=parent_id)) INTO protected FROM "Entrega" WHERE id=parent_id FOR UPDATE;
  IF protected THEN RAISE EXCEPTION 'Item de entrega assinada'; END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;

DROP TRIGGER IF EXISTS proteger_itens_assinados ON "EntregaItem";
CREATE TRIGGER proteger_itens_assinados BEFORE INSERT OR UPDATE OR DELETE ON "EntregaItem" FOR EACH ROW EXECUTE FUNCTION proteger_itens_assinados();

-- Bloqueia TRUNCATE pelas credenciais normais da aplicação.
CREATE OR REPLACE FUNCTION bloquear_truncate_assinaturas() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'TRUNCATE proibido em tabelas de entregas'; END; $$;
DROP TRIGGER IF EXISTS bloquear_truncate ON "Entrega";
CREATE TRIGGER bloquear_truncate BEFORE TRUNCATE ON "Entrega" FOR EACH STATEMENT EXECUTE FUNCTION bloquear_truncate_assinaturas();
DROP TRIGGER IF EXISTS bloquear_truncate ON "EntregaItem";
CREATE TRIGGER bloquear_truncate BEFORE TRUNCATE ON "EntregaItem" FOR EACH STATEMENT EXECUTE FUNCTION bloquear_truncate_assinaturas();

CREATE TABLE IF NOT EXISTS "EpiPdfOriginal" (
 "entregaId" TEXT PRIMARY KEY REFERENCES "Entrega"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
 "empresaId" TEXT NOT NULL, digest TEXT NOT NULL, "pdfSha256" TEXT NOT NULL,
 certificado TEXT NOT NULL, "criadoEm" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, dados BYTEA NOT NULL
);
CREATE OR REPLACE FUNCTION epi_original_bloqueado() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Original protegido contra edição, remoção e limpeza'; END; $$;
DROP TRIGGER IF EXISTS epi_original_guard ON "EpiPdfOriginal";
CREATE TRIGGER epi_original_guard BEFORE UPDATE OR DELETE OR TRUNCATE ON "EpiPdfOriginal"
FOR EACH STATEMENT EXECUTE FUNCTION epi_original_bloqueado();
DROP TRIGGER IF EXISTS epi_anexo_guard ON "FichaEpiAssinada";
CREATE TRIGGER epi_anexo_guard BEFORE UPDATE OR TRUNCATE ON "FichaEpiAssinada"
FOR EACH STATEMENT EXECUTE FUNCTION epi_original_bloqueado();
DROP TRIGGER IF EXISTS epi_anexo_delete ON "FichaEpiAssinada";
CREATE TRIGGER epi_anexo_delete BEFORE DELETE ON "FichaEpiAssinada"
FOR EACH ROW EXECUTE FUNCTION epi_original_bloqueado();
COMMIT;
SELECT tgrelid::regclass AS tabela,tgname,tgenabled FROM pg_trigger
WHERE tgname IN ('epi_original_guard','epi_anexo_guard','epi_anexo_delete','proteger_entrega_assinada','proteger_itens_assinados','bloquear_truncate')
AND tgrelid IN ('public."EpiPdfOriginal"'::regclass,'public."Entrega"'::regclass,'public."EntregaItem"'::regclass,'public."FichaEpiAssinada"'::regclass)
ORDER BY 1,2;
