# Previna-Se EPI • 11 | Implantação direta da 09

Use somente Previna-EPI-V11.zip. É uma atualização cumulativa da raiz da 09 original. Inclui 10 e 10.1. Mantenha o restante do projeto. Não execute comandos de instalação dos guias históricos. O layout geral foi preservado. A versão do motor nas assinaturas continua 10.

## 1. Preparar o Codespaces

Comece com a 09 na main, sem edições pendentes. Confira com git status. Se sua 09 está em outra branch, use essa branch como base e confira o diff do pull request. Se houver arquivos alterados ou conflito como “ma db push”, guarde o trabalho fora do repositório ou em commit próprio antes de trocar de branch. Não use reset, clean nem restaure arquivos às cegas.

Antes de arrastar o ZIP, rode na raiz do repositório limpo.

```bash
git status --short
git switch main && git pull --ff-only origin main && git switch -c homologacao/epi-v11
```

Arraste o ZIP **fechado** para a raiz, ao lado de package.json. A extração inclui .github e .env.example. Verifique que você está na nova branch e que só o ZIP é novo. Se fez mudanças próprias na 09, compare antes de substituir.

```bash
unzip -tq Previna-EPI-V11.zip &&
unzip -oq Previna-EPI-V11.zip &&
sha256sum -c ARQUIVOS-V11.sha256 &&
nvm install 24 && nvm use 24 &&
bash scripts/validar-v11.sh
```

O script instala dependências e verifica testes, modelos, tipos e build, sem migrar o banco. As chaves temporárias desse script servem só para a compilação local. Se falhar, pare antes do commit. Não envie arquivos .env, chaves, fotos ou documentos de colaboradores.

## 2. Neon e Vercel antes do push

Separe Preview e Production. Crie uma branch Neon de homologação com acesso restrito e dados de teste. Confira um ponto de recuperação da produção. No projeto Vercel, nas variáveis de ambiente, defina o banco de homologação só para Preview. Ajuste NEXTAUTH_URL para a origem HTTPS exata e estável do Preview, sem caminho. Se a URL só aparecer depois, ajuste e refaça o deploy do mesmo commit. Em Production preserve a origem real, por exemplo https://epi.previna-se.site se continuar sendo o domínio usado.

**Neon**. Nenhuma migração nova se a 09 foi aplicada integralmente. No SQL Editor do banco escolhido, execute apenas esta conferência.

```sql
SELECT tablename FROM pg_tables WHERE schemaname='public'
 AND tablename IN ('Colaborador','Entrega','AttemptBucket','EpiAudit','EpiPdfOriginal','LabTrial')
 ORDER BY 1;
SELECT c.relname, t.tgname, t.tgenabled FROM pg_trigger t
 JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='public' AND NOT t.tgisinternal
 AND c.relname IN ('EpiAudit','EpiPdfOriginal','Entrega','EntregaItem') ORDER BY 1,2;
```

Espere seis tabelas. Confira epi_audit_guard, epi_original_guard, proteger_entrega_assinada, proteger_itens_assinados e bloquear_truncate nas duas tabelas de entrega, ativos O ou A. Se faltarem, compare a instalação existente com a migração 09 antes de publicar. Nunca use db push, seed ou tests/run-local.sh no Neon ativo.

**Vercel**. Se a câmera V2 já funciona na 09, o V1SE entra por padrão. Confira estes valores em cada ambiente. As duas últimas linhas explicitam os padrões internos e são opcionais se ausentes. Uma configuração explícita incorreta bloqueia a câmera.

```dotenv
ONNXRUNTIME_NODE_INSTALL_CUDA=skip
EPI_LOCAL_PAD_ENABLED=true
EPI_LOCAL_PAD_SHA256=5ea7c96f5e45c3083d3dc4135a891c52b491a512d5b292fd111bbe51d68935a7
EPI_PAD_V1SE_ENABLED=true
EPI_PAD_V1SE_SHA256=6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa
```

Preserve DATABASE_URL, NEXTAUTH_SECRET, EPI_SIGNATURE_SECRET, EPI_AUDIT_KEY, EPI_LOCAL_STORAGE_KEY, EPI_LOCAL_PREVIOUS_KEY se usada e EPI_LOCAL_EMPRESA_ID (IDs autorizados separados por vírgula). Nunca troque as chaves existentes ao atualizar. Não use prefixo NEXT_PUBLIC para segredos. Mantenha EPI_BIOMETRIC_LAB_ENABLED=true só na homologação. Não é necessário contratar FACEIO ou Didit. Use Node 24.

## 3. Uma única subida do código

Confira o que será enviado. A lista literal inclui caminhos com colchetes e parênteses. Se o repositório tiver alterações próprias adicionais, revise o diff com atenção.

```bash
sha256sum -c ARQUIVOS-V11.sha256 &&
cut -c67- ARQUIVOS-V11.sha256 | git --literal-pathspecs add --pathspec-from-file=- &&
git add ARQUIVOS-V11.sha256 &&
git diff --cached --stat
```

Se tudo estiver correto, faça o único push.

```bash
git commit -m "Atualiza EPI 09 para 11 com dupla antifraude, auditoria, cofre e 2FA" &&
git push -u origin homologacao/epi-v11
```

Abra o pull request para main. Aguarde o Preview e a validação do GitHub, que usa PostgreSQL descartável. O Preview precisa de variáveis próprias. Mantenha o banco ativo separado. Guarde a referência do último deployment funcional.

## 4. Habilitar recursos por configuração

Os comandos Node a seguir usam variáveis já exportadas em terminal privado. Se usar arquivo privado fora do repositório, execute node --env-file=/caminho/privado --import tsx seguido do script. Nunca cole segredos no chat ou em logs. Variáveis do Codespaces não são transferidas automaticamente para a Vercel.

1. Execute `node --import tsx scripts/prontidao.ts`. A consulta é de leitura. Corrija FALHA. PENDENTE identifica controles ainda inativos. A consulta verifica a configuração do ambiente em que rodou, não lê o painel da Vercel.
2. Para 2FA, garanta dois administradores por empresa. **Só na primeira configuração**, confirme que não existe mapa TOTP já implantado. Em terminal privado execute `node --import tsx scripts/preparar-2fa.ts --primeiro-acesso`. Na pasta privada indicada, copie o conteúdo de vercel.json para a variável EPI_ADMIN_TOTP_JSON na Vercel. Não substitua o vercel.json do projeto. Use entrega-individual.json para entregar somente a chave da pessoa, por canal seguro. Use autenticador TOTP com SHA-1, 6 dígitos e 30 segundos. Faça primeiro em Preview com contas de teste e chaves diferentes. Cada ID incluído já exige código. Depois de testar acesso e recuperação dos responsáveis, configure EPI_REQUIRE_ADMIN_2FA=true. Administradores sem chave ficarão bloqueados. Guarde o mapa em cofre protegido e remova cópias temporárias. Para novos administradores acrescente um ID e chave Base32 individual de 32 caracteres ao mapa existente, sem recriar os demais.
3. E-mail na Vercel exige EPI_MAIL_URL (HTTPS de serviço compatível com POST JSON from, to, subject e text), EPI_MAIL_TOKEN (Bearer) e EPI_MAIL_FROM (remetente validado). O administrador preenche o e-mail na ficha e marca a confirmação. Após sucesso facial local ou PIN, a página solicita o envio automático do link. Mantenha a tela aberta. Forneça o código de 10 dígitos separadamente, com validade de 10 minutos e uso único. Se falhar, confira a auditoria e reemita na ficha. Aceitação pelo serviço não confirma entrega na caixa postal. O WhatsApp continua manual, sem código no link.
4. Na Vercel gere EPI_MONITOR_TOKEN exclusivo com `openssl rand -hex 32`. No GitHub crie o ambiente epi-controle em Settings > Environments. Em secrets desse ambiente configure o mesmo EPI_MONITOR_TOKEN, EPI_MONITOR_URL com a URL HTTPS de produção terminada em /api/saude-biometria e ALERT_URL com webhook HTTPS que aceite JSON com campo text. Nas variáveis do repositório, EPI_MONITOR_ENABLED=true habilita o monitor a cada 30 minutos na branch padrão. Verifique o resultado manual em Actions.
5. Para backups e âncoras configure um destino rclone com retenção imutável aplicada pelo provedor, credenciais sem exclusão ou substituição e acesso administrativo separado. Crie as pastas anchors, backups e evidencias sob um prefixo exclusivo do ambiente. Configure os secrets RCLONE_DATA com o conteúdo do arquivo de configuração rclone e EPI_REMOTE com o caminho, por exemplo cofre:empresa/producao. Não reutilize o destino de teste. O código sozinho não garante imutabilidade contra o dono do armazenamento.
6. Em máquina privada com age, gere a chave uma única vez com `age-keygen -o identidade-epi.txt` e obtenha a pública com `age-keygen -y identidade-epi.txt`. Preserve a privada fora do repositório, Vercel e GitHub, com recuperação protegida. Configure em epi-controle apenas AGE_RECIPIENT com a pública, BACKUP_DATABASE_URL com conexão direta de backup, CONTROL_DATABASE_URL com leitura e permissões específicas de limpeza e auditoria, EPI_SIGNATURE_SECRET e EPI_AUDIT_KEY iguais às do ambiente e ANCHOR_SECRET novo e exclusivo de 64 hexadecimais gerado por `openssl rand -hex 32`. Confira compatibilidade entre pg_dump e a versão do servidor.
7. Para o carimbo do manifesto, configure TSA_URL e TSA_CA (cadeia PEM confiável) de autoridade RFC 3161 compatível. A rotina verifica a resposta antes de enviar. O carimbo é do manifesto, não de cada assinatura. Para retenção aprovada do laboratório configure EPI_LAB_RETENTION_JSON no mesmo ambiente, por exemplo {"id-da-empresa":90}. Sem valor, os ensaios permanecem. A limpeza de temporários não exclui originais ou cadastros ativos.
8. Ative as variáveis de repositório EPI_VAULT_ENABLED=true e EPI_CONTROL_ENABLED=true com o destino preparado. Depois do merge, execute em Actions a Conferência externa EPI com inicial=true somente na primeira execução em destino vazio e após verificar a base. Nas demais, deixe false. A execução diária às 03h17 UTC verifica o histórico e os arquivos. O backup roda em tarefa independente. O cofre grava PDF e evidência cifrados e reconfere bytes anteriores por download. A primeira cópia inclui originais compatíveis já existentes. Monitore custos, tempo e volume. Não desative o cofre após ancorar nem reinicialize o histórico para contornar divergências. Se houver falha, preserve os arquivos e investigue.
9. Para recuperar um comprovante baixe o .json.age do cofre em diretório privado. Com AGE_IDENTITY_FILE apontando para a identidade privada e EPI_SIGNATURE_SECRET exportada, rode `node --import tsx scripts/abrir-cofre.ts arquivo.json.age pasta-nova`. Para restaurar backup, baixe .dump.age e .sha256 correspondentes, configure AGE_IDENTITY_FILE e RESTORE_EMPTY_URL para um banco isolado novo e vazio e execute `bash scripts/restore.sh arquivo.dump.age`. Confira hashes, contagens, acesso e descarte antes de qualquer uso. Nunca restaure diretamente sobre produção.

## 5. Aceite e publicação

- No Preview, confira login, 2FA, permissões, entrega de teste por PIN, download individual e recusa de código usado. Confira contestação por um administrador e decisão por outro. Teste indisponibilidade da câmera e mantenha alternativa por PIN ou papel.
- Confira o original na página pública pelo QR. Use prisma/sql/conferir-v10.sql trocando o marcador pelo ID da entrega. Em terminal autorizado execute `node --import tsx scripts/verificar-banco.ts ID_DA_ENTREGA` para conferir selos e cadeia. Campos ausentes em documentos históricos não são recriados.
- Só após validar o Preview, revisar as permissões e preparar as variáveis de produção, faça o merge do pull request na main ligada à Vercel. Verifique o commit publicado e repita as conferências na produção. Mudanças de variáveis podem exigir redeploy do mesmo código, sem novo push. Para recuar, restaure o deployment e configurações anteriores preservando o banco, originais e chaves. Não reverta proteções por SQL.
- Confira docs/testes-v11.txt e docs/CONTROLES-V10.md. O ensaio local não comprova operação do Neon, Vercel, GitHub Actions, provedor de e-mail, armazenamento ou TSA reais. Ainda exigem responsáveis externos a avaliação jurídica, RIPD e contratos finais, direitos de uso dos pesos, certificação de prova de vida e auditoria independente. Ensaios físicos e calibração com pessoas reais ficaram fora do escopo. Não há garantia de bloqueio de todo deepfake, câmera virtual ou injeção. Evite liberação irrestrita sem validação apropriada.
