-- Somente leitura. Esperam-se quatro linhas com estado ATIVO.
WITH esperado(tabela, gatilho) AS (
 VALUES ('Entrega','proteger_entrega_assinada'),('EntregaItem','proteger_itens_assinados'),
        ('Entrega','bloquear_truncate'),('EntregaItem','bloquear_truncate')
)
SELECT e.*, CASE WHEN t.oid IS NULL THEN 'AUSENTE'
 WHEN t.tgenabled IN ('O','A') THEN 'ATIVO' ELSE 'REVISAR' END AS estado,
 pg_get_triggerdef(t.oid) AS definicao, pg_get_functiondef(t.tgfoid) AS funcao
FROM esperado e LEFT JOIN pg_trigger t
 ON t.tgrelid=to_regclass(format('%I.%I',current_schema(),e.tabela))
 AND t.tgname=e.gatilho AND NOT t.tgisinternal;
