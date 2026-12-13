# Previna-Se EPI • Piloto facial 07

Atualização incremental sobre a versão 06. Aplique em uma branch de teste na raiz onde fica package.json. Não sobrescreva personalizações posteriores sem comparar o diff. Reutiliza faceTemplate, faceChallenge e EpiAudit. Nenhum SQL novo para a base 06. Não apague o histórico nem altere EPI_SIGNATURE_SECRET.

## Ativação em ambiente de testes

1. Use um banco de teste separado e NEXTAUTH_URL com a origem HTTPS exata desse ambiente. Confira se a auditoria abre. Mantenha as variáveis de autenticação, banco e EPI_SIGNATURE_SECRET (mínimo de 32 caracteres).
2. Em Vercel → Settings → Environment Variables, selecione apenas o ambiente de teste. Defina EPI_LOCAL_EMPRESA_ID com o ID da empresa de teste. Defina EPI_FACEIO_ENABLED=false e deixe DIDIT_EMPRESA_ID ausente nesse ambiente. O piloto tem prioridade para uma empresa. Outras empresas mantêm os fluxos configurados. Desligar um fornecedor no portal não cancela uma assinatura externa nem remove cadastros externos.
3. Gere uma chave exclusiva no terminal com o comando abaixo. Salve só o resultado em EPI_LOCAL_STORAGE_KEY. Guarde uma cópia segura. Não publique a chave, não use prefixo NEXT_PUBLIC e não envie por mensagem. Perder ou trocar a chave inviabiliza comparar referências antigas.

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

4. Após extrair os arquivos na raiz, no Codespaces execute os comandos abaixo em uma branch de teste limpa. Confira o diff antes de enviar. A pasta public/face-local é gerada no build e não precisa ir ao Git.

```bash
npm ci
npm test
npm run build
git add app components lib scripts tests next.config.mjs package.json package-lock.json LEIA-PRIMEIRO-07.md
git diff --cached --stat
git commit -m "Adiciona piloto facial local por entrega com desafio de movimentos"
git push -u origin HEAD
```

5. Faça novo deploy com as variáveis configuradas. Se usar Preview, confira NEXTAUTH_URL e o banco antes de acessar. Nunca use o banco de produção em testes.

## Homologação presencial

- Use apenas participantes voluntários e dados de teste. Confirme a identidade presencialmente. Como administrador, abra Colaboradores → cadastro facial, leia o aviso, obtenha o aceite e use Cadastrar rosto. Cadastros FACEIO e Didit não são importados. Um modelo legado em faceTemplate bloqueia o cadastro por segurança. Analise a origem antes de remover qualquer dado.
- Centralize o rosto e siga as cinco instruções, com boa luz. O desafio dura até dois minutos. Uma nova tentativa substitui a anterior para o mesmo colaborador. Aguarde oito segundos antes de reiniciar.
- Abra a ficha de uma entrega individual com CA e quantidade válidos. Confira os itens, marque o aceite e escolha Assinar esta entrega. Confira a ficha, o QR, o PDF e o histórico. No JSON procure method LOCAL, liveness experimental_motion e certified false. O selo HMAC protege o registro. Este fluxo não assina criptograficamente o PDF com certificado.
- Teste cancelar, negar câmera, rosto diferente, rosto parado e ficha alterada durante a captura. Em todos esses casos a ficha deve continuar sem assinatura eletrônica. Se houver aprovação indevida, suspenda o piloto. Teste remover a referência local como administrador e confira a preservação das fichas anteriores.
- Para desativar, remova EPI_LOCAL_EMPRESA_ID e refaça o deploy. Verifique quais fluxos antigos voltarão a ficar disponíveis. Desativar não exclui referências.

## Limites

A câmera envia cinco JPEGs ao servidor do sistema. Não registre corpos de requisição em logs, proxies ou ferramentas de monitoramento. A aplicação processa imagens em memória e guarda uma referência AES-256-GCM, sem salvar fotos na ficha. Não há API biométrica cobrada por consulta. Hospedagem, processamento e banco continuam sujeitos ao plano contratado.

Piloto supervisionado, sem certificação de prova de vida. Uma tentativa consumida não assina de novo, mas imagens gravadas ou fabricadas podem simular movimentos em nova sessão. Não há garantia de origem da câmera nem detecção de cadastros duplicados. Os limites de comparação e de movimento são experimentais. Antes de qualquer uso real, avalie taxas de erro e acessibilidade, licenças dos pesos dos modelos para uso comercial, proteção de dados, retenção, fornecedores de infraestrutura e a alternativa em papel. A decisão de usar biometria exige avaliação própria da empresa.

Validação local realizada com build, testes automatizados usando banco e câmera simulados, modelos em imagens de amostra e recusa de permissão simulada no Chromium. Falta homologar com câmera física, banco de teste e Vercel.
