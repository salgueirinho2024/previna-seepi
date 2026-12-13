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
