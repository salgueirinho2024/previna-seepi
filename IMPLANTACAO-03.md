# Previna-se EPI • atualização incremental 03
Base exigida: versão Auditoria 02 sobre Evidências 01. Não remova os demais arquivos do projeto.

## Corrigir a produção antes do deploy
A Vercel confirmou P2021 em public.EpiAudit. Até corrigir, operações que dependem da auditoria podem falhar. Confirme a gravação da entrega no portal antes de repeti-la.
1. Na Vercel, identifique o projeto, a branch e o banco usados por DATABASE_URL de Production, sem publicar as credenciais. Se for conexão pooled, compare com os dados de conexão correspondentes no Neon.
2. No SQL Editor dessa mesma base, execute prisma/sql/Corrigir-P2021.sql por inteiro. Ele cria a tabela e os índices caso faltem e instala a proteção de escrita. Não preenche eventos antigos. Testado duas vezes em banco local. Se o editor só mostrar RESET, rode depois prisma/sql/diagnostico-03.sql. Confira tabela_encontrada, leitura, insercao, uso_sequencia e protecao. Os privilégios exibidos são do usuário que executou a consulta. Confira também com a função da aplicação, se diferente.
3. Recarregue o histórico. O P2021 por tabela ausente não depende de nova publicação. Se persistir, compare o ambiente da Vercel e o banco em que rodou o SQL. Não use db push com perda de dados.

## Atualizar código
Copie os arquivos na raiz. Rode npm ci, npm test e npm run build. O build regenera o Prisma. Publique primeiro em homologação. A versão da tentativa mudou, então reabra fichas pendentes após atualizar. Não há troca de segredos nem cadastro de PIN.
A página dá uma orientação para falhas na leitura da auditoria após a verificação de acesso. A proteção do banco não substitui segregação de funções, backup e plano de descarte.
Teste com duas entregas e operadores distintos, cancelamento, CA faltante, divergência, histórico e exportação JSON. O aviso PAD_ATTACK vem do navegador e indica suspeita, não conclusão sobre o funcionário. A ausência do alerta não comprova vida.

## Dois modos
Sem EPI_PROOF_MODE, ou com pilot, o fluxo atual continua com associação pelo rosto e pela janela de tempo. O PDF identifica a ausência de atestado individual. Um AUTH atrasado de outra sessão ainda pode coincidir com a janela. Não use como prova exclusiva.
Não configure strict na produção atual. EPI_PROOF_MODE=strict exige EPI_PROOF_PUBLIC_KEY (Ed25519 pública, SPKI DER em base64, emissor confiável). A opção é um verificador de contrato experimental. O FACEIO nativo não entrega o formato abaixo. Sem emissor integrado e interface que entregue o desafio à sessão de captura, este modo bloqueia assinaturas faciais. Mantenha a via manual. O modo não transforma a biometria em assinatura qualificada.
Em modo estrito a falta da chave impede abrir uma tentativa. Um AUTH sem atestado válido recebe 422. Sem confirmação, a tentativa não assina. Não gere provas com a chave da aplicação e não assine automaticamente webhooks comuns para preencher o campo.

## Contrato experimental de homologação
O endpoint startFace retorna challenge = SHA256 UTF-8 hexadecimal de JSON.stringify(["epi-proof-v1", review, nonceHash]). review autentica a ficha e operador, nonceHash deriva do token aleatório da tentativa. Nunca entregue token, chave interna ou segredo de webhook ao navegador de terceiros. A integração futura deve passar somente challenge ao emissor, vinculando-o antes da captura à mesma sessão biométrica.
O emissor deve autenticar o evento e atestar presença na própria captura. Exigir ID único de origem, validade, revogação, chave pública homologada e identidade. O webhook autenticado de AUTH deve trazer epiProof com challenge, subject, eventId opaco, observedAt (milissegundos UTC), live=true e signature. subject é SHA256 hexadecimal de JSON.stringify([appId,facialId,challenge]). A assinatura Ed25519 em base64url sem padding cobre os bytes UTF-8 de JSON.stringify(["epi-proof-v1",appId,"AUTH",challenge,subject,eventId,observedAt,true]).
O servidor aceita somente o primeiro atestado coerente com a tentativa ativa de 120 segundos, rosto e empresa. A finalização confere token, operador, termo e itens e consome a tentativa. O recibo fica no JSON restrito. O keyId é SHA256 hexadecimal do texto base64 da chave SPKI. Conservar chaves públicas históricas para validação. Não há rotação automática, garantia externa de unicidade do ID ou verificação de revogação neste protótipo. A chave de teste é efêmera e gerada somente nos testes. Nenhuma integração de emissão externa foi homologada.
