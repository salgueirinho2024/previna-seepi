# Previna-Se EPI • assinatura local 10.1

Versão para homologação. Base utilizada Previna-EPI-Completo.zip da versão 09. O patch é relativo à raiz desse pacote. Não houve acesso direto ao GitHub, Vercel ou Neon do cliente. A instalação não altera o layout geral. Leia também docs/CONTROLES-V10.md. As instruções e listas anteriores a este guia são históricas.

## Novidades de manutenção 10.1

O mesmo pacote de alterações serve sobre a versão 09 ou 10 original. Escolha um único ZIP. A versão completa serve para instalação limpa. Preserve as configurações privadas e as chaves existentes. O motor continua na versão 10. Confira o registro de testes em docs/testes-10-1.txt.

- Na ficha, registre a contestação com motivo. Outro administrador da mesma empresa deve revisar e manter ou cancelar o documento com justificativa. Garanta dois administradores diferentes antes de ativar o fluxo. A página pública exibe a situação sem divulgar a justificativa. A emissão de código para envio por e-mail depende de ação do operador e integração configurada.
- No laboratório, filtre por motor antes de interpretar os indicadores gerais. PDF e JSON simulam limites separados por motor para testes válidos com pontuações completas. distance é limite exclusivo da distância, pad é mínimo inclusivo e n é total utilizável do cenário. Não use filtro por resultado para estimar desempenho. Não há ajuste automático ou validação populacional.
- Em terminal privado com DATABASE_URL de leitura do ambiente correto, EPI_SIGNATURE_SECRET e EPI_AUDIT_KEY já exportados, use `node --import tsx scripts/verificar-banco.ts ID_DA_ENTREGA`. Confira o resultado e os itens ausentes, inclusive em execuções com saída zero. Um documento antigo sem original não pode ser confirmado dessa forma. Nunca compartilhe chaves. A conferência local de selos não substitui comparação independente com arquivo externo.
- O ensaio de recuperação usou PostgreSQL 17 descartável, age e destino rclone local. Para repetir use cluster descartável conforme tests/run-local.sh com TEST_RESTORE=true e utilitários instalados. Nunca rode essa suíte contra Neon ativo. Valide separadamente a restauração em ambiente isolado do provedor, alertas, entrega de e-mail, carimbo e retenção imutável no destino contratado.

## 1. Atualização pelo Codespaces

Confira se o repositório contém a versão 09 e não tem trabalho local pendente. Se já houver alterações próprias após o pacote anterior, compare os arquivos antes de substituir. Não inclua arquivos pessoais, PDFs, dados reais ou segredos nos commits.

```bash
git status --short
git switch main && git pull --ff-only origin main
git switch -c homologacao/assinatura-v10-1
# Arraste o ZIP de alterações para a raiz. Se já copiou os arquivos extraídos, pule a linha seguinte.
unzip -o Previna-EPI-V10.1-Alteracoes.zip
nvm use 24 || nvm install 24
export ONNXRUNTIME_NODE_INSTALL_CUDA=skip
npm ci
sha256sum models/*.onnx
npm run lint && npm test && npm run typecheck && npm run build
git add next.config.mjs .env.example .gitignore .github/workflows app components lib models scripts tests docs prisma/sql/conferir-v10.sql GUIA-V10.md INICIO.md ALTERACOES-V10.txt
git diff --cached --stat
git commit -m "Integra MiniFASNet V1SE, evidências, TOTP e controle de integridade"
git push -u origin homologacao/assinatura-v10-1
```

**Neon** — para quem já aplicou a versão 09 com LabTrial, AttemptBucket, EpiAudit e EpiPdfOriginal, não há nova migração. Não execute db push nem seed no banco ativo. A consulta opcional prisma/sql/conferir-v10.sql é somente leitura. Substitua o marcador pelo ID interno da entrega. Compare o hash com a cópia baixada. O SQL não testa os HMAC.

## 2. Preview da Vercel

Antes do teste ajuste no ambiente Preview os quatro valores abaixo e confirme ONNXRUNTIME_NODE_INSTALL_CUDA=skip no build. Preserve as chaves de assinatura, biometria e auditoria existentes. Use a conexão da branch de teste e NEXTAUTH_URL com a origem exata do Preview. Se alterar variáveis depois do build, faça Redeploy.

```dotenv
EPI_LOCAL_PAD_ENABLED=true
EPI_LOCAL_PAD_SHA256=5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7
EPI_PAD_V1SE_ENABLED=true
EPI_PAD_V1SE_SHA256=6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa
```

Em homologação defina EPI_BIOMETRIC_LAB_ENABLED=true e confira EPI_LOCAL_EMPRESA_ID. A câmera exige os dois modelos nesta versão. Se um falhar, use PIN ou papel. Para rollback, volte ao deploy e variáveis da versão 09, sem apagar registros. Verifique leitura dos novos PDFs antes de reabrir o serviço.

Cadastre os dados do trabalhador na empresa correta antes de assinar. Campos ausentes continuam vazios. A ficha congela os valores disponíveis no momento da assinatura. Verifique se o trabalhador leu o aviso BIO-10 e escolheu o método sem pressão. Selecione a entrega, confira os itens e confirme. Procure EPI-LOCAL-10, LOCAL_SERVER_10, distância máxima, V2 e V1SE em cinco quadros no relatório. O operador deve acompanhar a identificação. Não trate a confirmação do aviso como consentimento jurídico automático.

Em nova ficha baixe o PDF original e o JSON v2. Execute em terminal privado que já tenha EPI_SIGNATURE_SECRET exportada, sem divulgar a chave.

```bash
node --import tsx scripts/conferir.ts evidencias-epi.json ficha-epi-assinada.pdf
```

O comando verifica os dois hashes e os dois HMAC. O JSON v1 antigo não inclui o selo de registro necessário. Para originais históricos arquivados, exporte novamente o JSON pela V10. A verificação criptográfica não consulta cancelamentos. Confira o status pelo QR e teste comparação com uma cópia alterada.

## 3. Segundo fator dos administradores

Disponível por TOTP de 6 dígitos, SHA-1, período de 30 segundos e janela adjacente. Configuração manual, sem cadastro automático. Em ambiente privado gere um segredo diferente por administrador com `openssl rand 20 | base32`. Entregue-o por canal seguro ao titular para inclusão no aplicativo autenticador. Configure EPI_ADMIN_TOTP_JSON na Vercel com um objeto JSON que mapeia cada ID de User, e não o de Empresa, à sua sequência Base32 de 32 caracteres. Nunca use o exemplo literalmente.

```json
{"UUID_DO_ADMIN":"SEGREDO_BASE32_INDIVIDUAL"}
```

Mesmo com EPI_REQUIRE_ADMIN_2FA=false, administradores já incluídos exigem código. Teste dois responsáveis e a recuperação administrativa no Preview. Só então use EPI_REQUIRE_ADMIN_2FA=true. Administradores sem segredo ficarão bloqueados, inclusive novos administradores até provisionamento. Proteja as permissões da Vercel. Em perda do aparelho confirme identidade com dois responsáveis, substitua só a chave da pessoa e faça redeploy. O vínculo da sessão anterior perde validade. Não há recuperação autônoma.

## 4. Controle externo opcional

Nenhum agendamento foi ativado pelo pacote. Os workflows só executam na branch padrão com as respectivas variáveis de habilitação. Recomendável manter o controle em repositório sob responsabilidade distinta, com revisão obrigatória do código, destino externo somente para acréscimo, política de retenção independente e acesso restrito ao ambiente GitHub epi-controle. O mesmo administrador com acesso a código, chaves e destino pode contornar controles.

1. Crie em destino rclone dedicado as pastas anchors e backups. Use conta sem exclusão ou sobrescrita, com versionamento e retenção WORM quando disponível. RCLONE_DATA recebe o conteúdo do arquivo de configuração rclone e EPI_REMOTE o caminho remoto exclusivo, por exemplo cofre:empresa/preview. Não misture ambientes. Teste leitura e criação de objetos com dados sintéticos.
2. No ambiente GitHub epi-controle configure CONTROL_DATABASE_URL com leitura restrita e permissões específicas para limpeza e auditoria, EPI_SIGNATURE_SECRET, EPI_AUDIT_KEY, ANCHOR_SECRET (segredo separado de 64 hex gerado com openssl rand -hex 32), BACKUP_DATABASE_URL direta com acesso de backup e AGE_RECIPIENT (apenas a chave pública age). Garanta pg_dump compatível com o servidor. A identidade privada age deve ficar fora de GitHub e Vercel.
3. ALERT_URL deve aceitar POST HTTPS com o campo text. Defina EPI_LAB_RETENTION_JSON apenas após aprovação da retenção por empresa. Exemplo de formato {"id-da-empresa":90}. Sem valor o histórico de testes permanece intocado. Contadores e resumos expirados são limpos na execução diária. Fichas, registros legais e referências faciais não são eliminados por esse agendamento.
4. Defina a variável do repositório EPI_CONTROL_ENABLED=true. Após conferir o estado inicial, execute manualmente Conferência externa EPI com inicial=true uma única vez em destino vazio. A rotina diária às 03h17 UTC verifica histórico e arquivos, compara o último manifesto, envia alertas agregados, grava nova âncora e faz dump cifrado. O backup é uma tarefa separada e confere os bytes no destino. Verifique os dois resultados mesmo se apenas um falhar. Mantenha um segundo plano de recuperação. Não reinicialize uma âncora em caso de divergência.
5. Para um carimbo sobre o manifesto configure TSA_URL e TSA_CA em PEM de uma autoridade RFC 3161 compatível. Requer aceitação do serviço e validação da cadeia. Guarde manifesto, token e cadeia. Isso não carimba individualmente a hora de cada assinatura. A contratação e validação externa permanecem pendentes.
6. Para monitorar a implantação configure EPI_MONITOR_TOKEN de pelo menos 32 caracteres na Vercel e no ambiente GitHub. EPI_MONITOR_URL recebe a URL HTTPS completa terminada em /api/saude-biometria. Ative EPI_MONITOR_ENABLED=true no repositório. O workflow tenta executar a cada 30 minutos e envia alerta em caso de falha. O teste sintético não comprova precisão. Há custo potencial de Actions, CPU Vercel, tráfego, retenção externa, TSA e e-mail.
7. Restaure em banco isolado conforme docs/SEGURANCA.md. Confira as contagens, selos, registros, QR e permissões. Nenhuma restauração no Neon real foi executada.

E-mail continua condicionado ao destinatário conferido na emissão e à API EPI_MAIL_URL, EPI_MAIL_TOKEN e EPI_MAIL_FROM. O link de WhatsApp não leva PIN, código nem nome. O envio depende da ação do operador. Não houve disparos reais.
