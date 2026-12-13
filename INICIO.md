> Para atualizar da versão 09, siga somente LEIA-PRIMEIRO.md. Os guias anteriores são históricos.

> O motor biométrico continua na versão 10.

# Previna-Se EPI · 13 de dezembro de 2026

**Versão para homologação supervisionada. Comercialização biométrica pendente.** Esta página substitui instruções de etapas anteriores. Não houve publicação nem uso de dados do banco do cliente.

## Antes de começar

1. O ZIP de origem incluía uma conexão em .env.save. Rotacione a credencial se real, confira acessos e cópias no histórico e atualize os ambientes que dependem dela. Excluir do commit atual não elimina o histórico. Preserve EPI_SIGNATURE_SECRET e a chave biométrica existente em cofre separado.
2. Use a raiz do projeto no Codespaces, Node 24 e uma branch nova. O ZIP de alterações é relativo à raiz do ZIP original. Em um repositório com mudanças posteriores, compare antes de sobrepor. O arquivo ALTERACOES.txt relaciona os caminhos. Os arquivos removidos são .env.save (segredo), ma db push (saída de terminal) e tsconfig.tsbuildinfo (cache). Não copie credenciais para o repositório.
3. Crie um banco Neon separado para Preview, de preferência com dados fictícios. Não aponte um Preview público ao banco real. Faça backup antes de qualquer migração. Restrinja os acessos do Preview.

```bash
git status --short
git switch -c homologacao/epi-integridade-20261213
# Extraia agora o ZIP na raiz. Remova do índice os arquivos indevidos.
git rm --cached --ignore-unmatch .env.save 'ma db push' tsconfig.tsbuildinfo
export ONNXRUNTIME_NODE_INSTALL_CUDA=skip
npm ci
cp -n .env.example .env
# Preencha .env em particular conforme a seção abaixo
npx prisma validate
npm run lint
npm test
npm run typecheck
npm run build
```

### Banco

Em uma cópia do esquema original, confira os objetos existentes no Neon. A migração é incremental, sem baseline do Prisma Migrate. Para esta versão use execução explícita. Em banco totalmente vazio e descartável crie antes as tabelas com `npx prisma db push`. Nunca faça reset ou db push em banco com dados. Se a estrutura de origem diferir do ZIP, compare primeiro e pare em qualquer incompatibilidade.

```bash
set -e
for f in prisma/sql/faceio.sql prisma/sql/proteger-assinaturas.sql prisma/sql/auditoria-02.sql prisma/sql/local-hardening.sql prisma/sql/protecao-04.sql prisma/migrations/20261213_integridade/migration.sql
do
  npx prisma db execute --schema prisma/schema.prisma --file "$f"
done
npm run dev
```

O SQL histórico de nome faceio só mantém a estrutura. O serviço está desativado. Confira as proteções com prisma/sql/conferir-protecoes.sql e teste obtenção de ficha histórica. Agende diariamente prisma/sql/limpeza-temporarios.sql para descartar contadores e resumos vencidos. O agendamento não está instalado. Use usuário de migração distinto da aplicação. A aplicação precisa de leitura e escrita operacionais, uso de sequências e inserção e leitura de originais e auditoria. Não conceda propriedade, DDL, TRUNCATE ou alteração e exclusão nesses dois arquivos históricos. Teste as permissões com a função real.

### Variáveis

- DATABASE_URL aponta ao PostgreSQL de cada ambiente. NEXTAUTH_URL é a origem exata HTTPS sem barra final, inclusive no Preview, ou http://localhost:3000 em desenvolvimento. NEXTAUTH_SECRET assina sessões.
- EPI_SIGNATURE_SECRET mantém os selos e requer pelo menos 32 caracteres. EPI_AUDIT_KEY exige 64 caracteres hexadecimais independentes. Sem ela o login e as novas operações protegidas ficam indisponíveis. Gere cada segredo novo separadamente com `openssl rand -hex 32`. Não substitua segredos históricos.
- EPI_LOCAL_EMPRESA_ID contém IDs autorizados separados por vírgula. Vazio desativa o facial. EPI_LOCAL_STORAGE_KEY tem 64 caracteres hexadecimais. EPI_LOCAL_PREVIOUS_KEY é opcional para leitura durante rotação. EPI_LOCAL_PAD_ENABLED=true exige o V2 e EPI_LOCAL_PAD_SHA256 conforme .env.example. Modelo ausente ou hash divergente bloqueia o fluxo facial.
- EPI_PAD_V1SE_ENABLED=true com o arquivo distribuído e EPI_PAD_V1SE_SHA256 de .env.example. EPI_BIOMETRIC_LAB_ENABLED=true só em testes supervisionados. SEED_PASSWORD apenas para seed sintético, nunca rodar seed em produção.
- EPI_MAIL_URL opcional é uma API HTTPS autorizada de envio por POST JSON com from, to em lista, subject, text e cabeçalho Bearer EPI_MAIL_TOKEN. EPI_MAIL_FROM é o remetente verificado. A resposta HTTP 2xx significa aceitação, sem confirmar entrega. Sem configuração use o link manual. Não há uso de fornecedores biométricos pagos. Não exponha segredos em NEXT_PUBLIC.
- BACKUP_DATABASE_URL, AGE_RECIPIENT, RESTORE_EMPTY_URL e AGE_IDENTITY_FILE são exclusivos da máquina de manutenção. EPI_INTEGRATION_TEST é definido pelo teste local.

### GitHub e Vercel

```bash
git add .env.example .gitignore .github app components lib prisma scripts tests docs INICIO.md README.md ALTERACOES.txt package.json package-lock.json next.config.mjs eslint.config.mjs
git diff --cached --stat
git diff --cached --check
git commit -m "feat: reforça assinatura local, arquivo PDF, auditoria e laboratório de EPI"
git push -u origin homologacao/epi-integridade-20261213
```

Confira no projeto Vercel se a branch de produção continua main. Configure as variáveis apenas em Preview, Node 24, variável de build ONNXRUNTIME_NODE_INSTALL_CUDA=skip, instalação npm ci e build npm run build. Use domínio estável de homologação em NEXTAUTH_URL. Teste o QR nesse domínio. Não promova o Preview. Confirme CPU, memória de pico, cold start, limites de execução e tamanho na conta. As rotas de câmera têm 30 segundos de duração máxima declarada. PDFs em bytea aumentam armazenamento e transferência do Neon. Compute, tráfego, backup, e-mail e certificação podem ter custo.

## Manual rápido

1. Entre como administrador, confirme o CNPJ em Configurações, cadastre a unidade e selecione setor, unidade e colaborador. Confira identidade presencialmente e apresente /privacidade e /termos. Escolha PIN particular de 8 a 12 dígitos, cadastro facial voluntário ou papel.
2. Na nova entrega confira os itens, quantidades e CAs. Abra a ficha individual. O trabalhador lê e confirma por conta própria. Para facial, permita câmera, mantenha só um rosto de frente e use luz uniforme. Se falhar, use PIN ou imprima. Não force nova coleta após recusa.
3. Baixe o original. O administrador pode emitir PDF de evidências ou JSON. Para comprovante, gere o código e entregue pessoalmente. Envie só o link pelo WhatsApp ou e-mail. O colaborador acessa o QR e digita o código de dez dígitos, de uso único e válido por dez minutos. O código é distinto do PIN. A comparação de PDF ocorre no próprio dispositivo.
4. Em caso de erro, administrador abre Cancelar documento, justifica e confirma. O QR passa a indicar cancelamento. O original e os eventos permanecem. Reconcilie o estoque separadamente antes de uma nova entrega. Não existe vínculo automático entre versões nem estorno automático.
5. Em Auditoria confira alertas, selo final e impressão. No Laboratório escolha cadastro e modalidade antes de capturar. Invalide rótulos errados com motivo, filtre e exporte. PDF pelo diálogo de impressão. O histórico mostra até mil testes recentes por empresa.

Leia docs/SEGURANCA.md, docs/PRIVACIDADE.md, docs/TESTES.md e docs/CHECKLIST.md antes da liberação.
