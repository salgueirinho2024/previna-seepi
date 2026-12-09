# Previna-se EPI — implantação e homologação

## O que esta versão entrega

A ficha eletrônica é assinada pelo **PIN individual**. A conferência exibida na ficha tem um selo de revisão vinculado ao operador e ao conteúdo da entrega. O servidor confronta o selo com o conteúdo atual, verifica o PIN, registra o aceite e sela a evidência numa transação. A evidência registra empresa, colaborador, matrícula quando informada, operador, data e hora UTC, declaração, EPIs, CAs e quantidades, com SHA-256 e HMAC-SHA256. O PDF usa o conteúdo selado, inclusive após uma mudança de nome do EPI no catálogo. A opção **Abrir original para imprimir** abre o PDF, e o QR consulta a integridade do registro sem disponibilizar a ficha pública.

O cadastro pela câmera é **supervisionado**, opcional e limitado a uma empresa autorizada por implantação. O servidor exige conta administrativa da empresa, PIN individual, confirmação de identificação presencial, operação temporária de cinco minutos, evento novo de cadastro com Bearer do FACEIO e consulta REST de existência. Cada recibo ENROLL pode ser consumido uma única vez. O banco impede outro vínculo para a mesma combinação de aplicação e Facial ID. O identificador fica criptografado com AES-256-GCM, com contexto de empresa e colaborador. O sistema recebe o identificador e descarta os campos adicionais do webhook, como idade, gênero e IP. A exclusão utiliza o identificador armazenado no servidor, suspende o uso durante eventual falha e permite nova tentativa e recadastro após confirmação.

O teste de câmera na ficha usa `authenticate()` e compara o identificador retornado com o vínculo da empresa e do colaborador. Seu resultado é informativo. O webhook de autenticação autenticado por Bearer é reconhecido e descartado sem produzir evidência. A aplicação aceita apenas a rota de assinatura por PIN para novas fichas eletrônicas. As assinaturas existentes e fichas anexadas seguem disponíveis. O administrador pode excluir, individualmente, os vetores do piloto anterior. As tabelas e campos legados permanecem para compatibilidade.

## 1. Banco Neon

1. Faça uma branch de homologação com o esquema e dados sintéticos ou devidamente saneados. Reserve Production para o banco existente.
2. No **SQL Editor** da branch de homologação, execute todo o conteúdo de `prisma/sql/faceio.sql` e depois `prisma/sql/proteger-assinaturas.sql`. O primeiro arquivo adiciona colunas, índice, recibos e proteção de exclusão de colaborador. O segundo instala proteções transacionais de atualização, exclusão e truncamento de fichas seladas e de seus itens.
3. Teste Preview com esse banco. Antes da liberação, confirme o ponto de restauração do Neon e aplique os mesmos dois SQL, nessa ordem, na branch Production.
4. Evite executar `prisma db push`, `migrate reset` ou a semente contra o banco de produção. Esta versão usa o esquema Prisma existente com SQL incremental. Para uma base local vazia de teste, use as instruções de reprodução no relatório de testes.

## 2. Vercel

1. Abra o projeto **Previna-se EPI**. Em **Settings → Build and Deployment**, selecione Node.js 24.x. Use preset Next.js, instalação `npm ci` e build `npm run build`. O `postinstall` gera o Prisma Client. A versão foi atualizada para Next.js 16 e React 19, incluindo os parâmetros assíncronos nas páginas e rotas existentes.
2. Em **Settings → Environment Variables**, confira ou configure os valores abaixo no ambiente correto. Em Preview, use banco, domínio e aplicação FACEIO próprios de teste. Em Production, use o domínio público abaixo e as credenciais já cadastradas.

| Variável | Production |
| --- | --- |
| `DATABASE_URL` | Conexão Neon de Production já usada pelo projeto, com TLS. |
| `NEXTAUTH_URL` | `https://epi.previna-se.site`, sem barra final. |
| `NEXTAUTH_SECRET` | Preserve a chave atual de sessão. |
| `EPI_SIGNATURE_SECRET` | Preserve exatamente a chave que selou fichas existentes. Se for a primeira implantação com selagem, gere um segredo novo com `openssl rand -hex 32`. |
| `NEXT_PUBLIC_FACEIO_PUBLIC_ID` | `fioa2b8e` para a aplicação informada. |
| `FACEIO_API_KEY` | Use a chave REST privada existente da mesma aplicação. |
| `FACEIO_WEBHOOK_TOKEN` | Use o token **Webhooks** da mesma aplicação. |
| `EPI_FACEIO_STORAGE_KEY` | Chave nova e independente, gerada uma vez com `openssl rand -hex 32`. Guarde-a em local seguro. |
| `EPI_FACEIO_EMPRESA_ID` | ID interno da única empresa autorizada para essa aplicação FACEIO. Considere o contrato e a decisão do controlador antes de preencher. Em caso de dúvida, confira o campo `id` na tabela `Empresa` do Neon. |
| `EPI_FACEIO_ENABLED` | `false` no primeiro deploy. Use `true` na homologação controlada, após preparar o webhook e o aviso do controlador. |

3. Faça novo deploy depois de alterar variáveis. Quando a homologação e a avaliação jurídica forem concluídas, habilite o módulo no ambiente autorizado. Mantenha o ID, a empresa e a chave de armazenamento estáveis enquanto houver vínculos ativos. A troca dessa configuração requer migração planejada dos vínculos ou exclusão confirmada e recadastro. A chave de HMAC das fichas é independente da chave biométrica.
4. Os anexos `.env.save` e a saída de terminal do projeto recebido foram excluídos do ZIP. Caso algum desses arquivos contendo credenciais reais tenha circulado ou sido versionado, rotacione a credencial exposta no serviço correspondente. Para o segredo histórico de selagem, planeje a preservação da verificação dos registros antes de trocar a chave.

## 3. FACEIO Console

1. Entre em [FACEIO Console](https://console.faceio.net/), abra **Application Manager**, selecione `fioa2b8e` e confirme o motor PixLab Insight e o plano.
2. Abra a aba **Webhooks** e salve `https://epi.previna-se.site/api/faceio/webhook`. Use o token mostrado nessa aba para `FACEIO_WEBHOOK_TOKEN`. A rota espera HTTPS, POST JSON e o cabeçalho `WWW-Authenticate: Bearer …` conforme o fornecedor. Se uma proteção de deployment interceptar a chamada, use um endpoint HTTPS acessível ao FACEIO e preserve a autenticação por Bearer na aplicação.
3. Em **Security**, restrinja a origem ao domínio HTTPS autorizado, ative **Prevent Same User from Enrolling Twice or More** e confira as proteções de PIN compatíveis com sua aplicação. O PIN do widget e o PIN individual do Previna-se são credenciais distintas. Confira o comportamento do widget após cada operação. Em caso de erro ao reiniciar uma sessão, recarregue a página.
4. Em Preview com aplicação de teste, confirme recebimento em menos de seis segundos, retorno 200, rejeição de token incorreto e que a ficha segue pendente após AUTH. Use somente o roteiro de homologação autorizado pelo controlador, sem dados de colaboradores reais. Para a entrega por PIN, confirme download, impressão, leitura do QR e que o PDF exige sessão da empresa.
5. Se a captura FACEIO terminar, mas a confirmação do vínculo falhar, mantenha a página aberta e tente **Confirmar vínculo FACEIO** antes dos cinco minutos. Se houver cadastro remoto sem vínculo local, revise-o no console com um administrador autorizado do fornecedor e elimine o registro órfão antes de recadastrar. A aplicação não exclui um Facial ID livremente indicado pelo navegador.

## 4. GitHub Codespaces

Abra um Codespace no repositório existente e envie o ZIP para `/tmp/Previna-se-EPI-FACEIO.zip`. Execute o bloco na raiz do checkout, com a árvore de trabalho limpa. O bloco cria uma branch, copia o projeto e abre caminho para um deploy Preview via integração Vercel.

```bash
git status --short
git switch -c atualizacao/faceio-epi
epi_extract=$(mktemp -d)
unzip -q /tmp/Previna-se-EPI-FACEIO.zip -d "$epi_extract"
cp -a "$epi_extract/previna-seepi-main/." .
git rm --ignore-unmatch -- .env.save 'ma db push' tsconfig.tsbuildinfo \
  lib/face-validation.cjs lib/face-validation.d.cts \
  tests/face-validation.test.cjs tests/evidence.test.cjs
npm ci
npm test
npm run typecheck
npm run build
git status --short
git add -A
git diff --cached --stat
git commit -m "Integra FACEIO supervisionado e reforça assinatura por PIN"
git push -u origin atualizacao/faceio-epi
```

Abra um pull request para a branch de produção configurada no projeto. Aplique o SQL de produção antes de efetivar o merge que publica a versão. Arquivos `.env`, `.env.local` e credenciais não pertencem ao commit. Em caso de rollback, redeploy da versão anterior mantendo o esquema aditivo e as chaves. Se a versão anterior contiver o piloto, mantenha `EPI_FACE_PILOT=false` no rollback.

## 5. Procedimento de entrega

1. Em **Colaboradores**, cadastre o PIN individual com o colaborador presente e peça que ele o digite em particular. O responsável deve conferir presencialmente a identidade. O fluxo atual depende desse procedimento, pois o operador autenticado tem acesso à estação de entrega.
2. Registre e finalize a entrega. Em **Ficha desta entrega**, peça ao colaborador que confira o conteúdo, selecione a confirmação expressa e digite seu PIN.
3. Baixe ou abra o PDF original para imprimir. Para a via em papel, imprima a ficha pendente, recolha a assinatura manuscrita e envie o PDF ou a foto em **Ver entrega e anexo**. A via em papel tem o anexo como comprovante.
4. O teste facial, quando disponível, é facultativo. Em caso de perda de PIN, siga a rotina presencial do responsável pela empresa e disponibilize a via impressa.

## 6. Limitações técnicas e jurídicas

- O Starter documenta webhooks e REST, sem a camada avançada de detecção de deepfakes e apresentação anunciada para Pro ou superior. O evento AUTH não possui desafio assinado, nonce de entrega ou identificador único verificável desta autenticação na API consultada. O payload de webhook é de Business ou superior e corresponde aos dados de **cadastro**, sem comprovar a entrega. O REST CHECK confirma existência do Facial ID, sem atestar uma autenticação. A assinatura facial exigiria evidência independente autenticada pelo fornecedor, de uso único, vinculada de ponta a ponta ao desafio emitido para a ficha.
- O vínculo de cadastro no Starter é supervisionado. O servidor verifica um registro novo e a existência do ID, mas o fornecedor não atesta que a captura veio do desafio do Previna-se ou da identidade civil informada. Uma estação adulterada ainda exige controles presenciais. O ID público do widget tampouco é um segredo. A segregação da base do Previna-se usa o ID da empresa, e o índice biométrico do fornecedor fica restrito a uma única empresa autorizada. Use aplicações e origens dedicadas para outros controladores.
- Os recibos de cadastro guardam apenas pseudônimo HMAC e datas. A configuração inicial conserva esses marcadores para impedir reprocessamento de IDs. O controlador deve definir retenção proporcional, tratamento de recibos órfãos e backups e procedimento para revalidação antes de qualquer expurgo. Excluir o dado de reconhecimento no serviço e desvinculá-lo localmente são atos separados da retenção legal da ficha assinada.
- Confirme a hipótese aplicável do art. 11 da LGPD, necessidade e proporcionalidade, os papéis contratuais, suboperadores, regiões efetivamente usadas, medidas de segurança, descarte, canais e prazos. Avalie a necessidade de RIPD, liberdade de escolha na relação de emprego e o procedimento equivalente sem biometria. A confirmação da entrega e a leitura do aviso são atos distintos e não presumem consentimento como base legal. Complemente o aviso com a identidade e o contato do controlador, retenções, destinatários e destinos efetivos.
- Para transferências internacionais, documente a hipótese legal e o mecanismo aplicável do art. 33 da LGPD e da Resolução CD/ANPD nº 19/2024, incluindo cláusulas-padrão quando forem o mecanismo usado. Confira as regiões e contratos de FACEIO/PixLab Insight, Vercel e Neon para o ambiente concreto.
- A NR-06 admite registro eletrônico do fornecimento e exige capacidade de extrair relatórios. O PDF e os relatórios existentes integram essa rotina. A MP nº 2.200-2/2001, art. 10, § 2º, trata da admissão ou aceitação de outros meios de prova. O HMAC é um selo interno do registro e depende da guarda do segredo. O QR confere o registro salvo. O valor probatório depende das circunstâncias, controles e do aceite do meio pelas partes. 
- A versão foi testada localmente. A implantação real, o equipamento de câmera e o webhook do fornecedor em Vercel ainda requerem homologação. Consulte [RELATORIO-TESTES.md](RELATORIO-TESTES.md).

## Fontes oficiais

- [FACEIO — integração do widget](https://faceio.net/integration-guide), [webhooks](https://faceio.net/webhooks), [REST](https://faceio.net/rest-api), [planos](https://faceio.net/pricing) e [opções de segurança](https://faceio.net/security-best-practice)
- [Ministério do Trabalho e Emprego — NR-06 e registro de fornecimento](https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/novas_nrs_)
- [MP nº 2.200-2/2001](https://www.planalto.gov.br/ccivil_03/mpv/antigas_2001/2200-2.htm) e [LGPD](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709compilado.htm)
- [Resolução CD/ANPD nº 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)
- [Vercel — variáveis de ambiente](https://vercel.com/docs/environment-variables/managing-environment-variables)
