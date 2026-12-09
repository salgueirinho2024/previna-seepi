> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Etapa 4 — controles adicionais
- Desafios aleatórios de piscada e rotação, vinculados ao token de uso único. O servidor verifica a sequência declarada, não os movimentos reais. Continua piloto, vulnerável a clientes adulterados e vídeos.
- Aviso de privacidade com confirmação de leitura no cadastro facial; exclusão do vetor e desafio por administrador, preservando assinaturas e PIN. A confirmação de leitura não é base legal nem consentimento presumido.
- SQL reforçado com bloqueio de linha para alterações de itens. Aplicar prisma/sql/proteger-assinaturas.sql no Neon de homologação após db push. Proprietários do banco podem desativar triggers; usar papel de aplicação sem privilégios DDL, backups e auditoria externa. A consistência concorrente do snapshot de assinatura ainda requer teste transacional.
- A empresa controladora deve definir base legal para dados sensíveis (art. 11 LGPD), finalidade, prazo de retenção, canal de direitos, política de backups e descarte, avaliação de riscos e procedimento de incidentes. Não ativar biometria antes disso. PIN é alternativa. Modelos faciais carregados de CDN; não há envio de vídeo neste fluxo.
- Não foram realizados build completo, teste físico, teste SQL em Neon nem auditoria LGPD. Manter EPI_FACE_PILOT desativado em produção.
