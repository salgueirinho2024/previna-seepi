-- Somente leitura. Substitua o valor pelo ID da entrega que deseja verificar.
WITH alvo AS (SELECT 'COLE_O_ID_DA_ENTREGA'::text AS id)
SELECT e.id, e.assinado, a."entregaId" IS NOT NULL AS arquivado,
 e."signatureDigest" = encode(sha256(convert_to(e."signaturePayload",'UTF8')),'hex') AS registro_confere,
 a.digest=e."signatureDigest" AND a."empresaId"=e."empresaId" AS vinculo_confere,
 a."pdfSha256"=encode(sha256(a.dados),'hex') AS pdf_confere,
 a."pdfSha256" AS hash_pdf,
 e."signaturePayload"::jsonb->'audit'->>'channel' AS motor,
 EXISTS(SELECT 1 FROM "EpiAudit" l WHERE l."empresaId"=e."empresaId" AND l."entregaId"=e.id AND l.evento='DOCUMENTO_CANCELADO') AS cancelado
FROM alvo JOIN "Entrega" e ON alvo.id=e.id
LEFT JOIN "EpiPdfOriginal" a ON a."entregaId"=e.id;
