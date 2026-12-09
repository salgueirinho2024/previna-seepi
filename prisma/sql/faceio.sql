BEGIN;

-- Compatível com bancos anteriores ao piloto facial.
ALTER TABLE "Colaborador"
  ADD COLUMN IF NOT EXISTS "signaturePin" TEXT,
  ADD COLUMN IF NOT EXISTS "signatureLockedUntil" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "faceTemplate" TEXT,
  ADD COLUMN IF NOT EXISTS "faceChallenge" TEXT,
  ADD COLUMN IF NOT EXISTS "faceioFingerprint" TEXT,
  ADD COLUMN IF NOT EXISTS "faceioEncryptedId" TEXT,
  ADD COLUMN IF NOT EXISTS "faceioEnrollment" TEXT,
  ADD COLUMN IF NOT EXISTS "faceioDeleting" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Entrega"
  ADD COLUMN IF NOT EXISTS "signaturePayload" TEXT,
  ADD COLUMN IF NOT EXISTS "signatureDigest" TEXT,
  ADD COLUMN IF NOT EXISTS "signatureSeal" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "Colaborador_faceioFingerprint_key" ON "Colaborador" ("faceioFingerprint");

CREATE TABLE IF NOT EXISTS "FaceioEnrollmentReceipt" (
  "fingerprint" TEXT PRIMARY KEY,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "consumedAt" TIMESTAMP(3)
);

CREATE OR REPLACE FUNCTION proteger_colaborador_faceio() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."faceioFingerprint" IS NOT NULL OR OLD."faceTemplate" IS NOT NULL THEN
    RAISE EXCEPTION 'Remova o cadastro biométrico antes de excluir o colaborador';
  END IF;
  RETURN OLD;
END; $$;
DROP TRIGGER IF EXISTS proteger_colaborador_faceio ON "Colaborador";
CREATE TRIGGER proteger_colaborador_faceio BEFORE DELETE ON "Colaborador"
FOR EACH ROW EXECUTE FUNCTION proteger_colaborador_faceio();

COMMIT;
