-- Aplicar após prisma db push, em ambiente de teste primeiro.
CREATE OR REPLACE FUNCTION proteger_entrega_assinada() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD."signaturePayload" IS NOT NULL THEN
  RAISE EXCEPTION 'Entrega eletronicamente assinada: alteração ou exclusão bloqueada';
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS proteger_entrega_assinada ON "Entrega";
CREATE TRIGGER proteger_entrega_assinada BEFORE UPDATE OR DELETE ON "Entrega" FOR EACH ROW EXECUTE FUNCTION proteger_entrega_assinada();

CREATE OR REPLACE FUNCTION proteger_itens_assinados() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP <> 'INSERT' THEN
  IF EXISTS (SELECT 1 FROM "Entrega" WHERE id=OLD."entregaId" AND "signaturePayload" IS NOT NULL) THEN RAISE EXCEPTION 'Item de entrega assinada'; END IF;
 END IF;
 IF TG_OP <> 'DELETE' THEN
  IF EXISTS (SELECT 1 FROM "Entrega" WHERE id=NEW."entregaId" AND "signaturePayload" IS NOT NULL) THEN RAISE EXCEPTION 'Item de entrega assinada'; END IF;
  RETURN NEW;
 END IF;
 RETURN OLD;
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

-- Serializa mudanças de itens com a assinatura da entrega.
CREATE OR REPLACE FUNCTION proteger_itens_assinados() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent_id text; signed_payload text;
BEGIN
 FOR parent_id IN SELECT DISTINCT x FROM unnest(ARRAY[CASE WHEN TG_OP <> 'INSERT' THEN OLD."entregaId" END, CASE WHEN TG_OP <> 'DELETE' THEN NEW."entregaId" END]) AS t(x) WHERE x IS NOT NULL ORDER BY x LOOP
  SELECT "signaturePayload" INTO signed_payload FROM "Entrega" WHERE id=parent_id FOR UPDATE;
  IF signed_payload IS NOT NULL THEN RAISE EXCEPTION 'Item de entrega assinada'; END IF;
 END LOOP;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END; $$;
