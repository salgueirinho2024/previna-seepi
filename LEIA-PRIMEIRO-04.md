# Previna-se EPI • atualização 04
Aplicar sobre Evidências 03 + Horário de Brasília, com a auditoria 02 em funcionamento. Esta atualização é incremental. Se lib/individual-proof.ts não existe, aplique a 03 primeiro. Não substitua o repositório inteiro.

## 1. Banco antes da publicação
Faça uma branch de homologação no Neon. Execute prisma/sql/protecao-04.sql por inteiro no SQL Editor da base de teste. A consulta final deve listar 7 gatilhos habilitados (O). O script instala a tabela de originais, reforça as proteções anteriores e não apaga entregas. Garanta à aplicação SELECT e INSERT na nova tabela, sem poderes de proprietário. Repita no banco de produção antes de publicar, após homologação. Não use db push com perda de dados.
Uma entrega assinada em papel, eletronicamente ou com ficha digitalizada não pode ser excluída ou desfeita. Um anexo de papel pode ser adicionado uma vez. Revise o arquivo antes do envio. Não é possível sobrescrevê-lo. Devoluções devem manter o original. Retenção e descarte autorizado exigem política própria. Os gatilhos não protegem contra quem administra o esquema.

## 2. Projeto
Na raiz do Codespaces, copie os arquivos preservando as pastas. Execute npm ci, npm test e npm run build. Não remova package-lock.json. Reabra fichas pendentes após publicar. A mudança de versão invalida tentativas abertas. Não há PIN adicional do Previna-se.

## 3. Conferência de presença
No modo padrão, após a câmera e o evento AUTH, o servidor sorteia três palavras. O operador deve estar presente, conferir a identidade, solicitar que o trabalhador repita ou sinalize as palavras e só então confirmar a declaração em até 60 segundos, dentro dos 120 segundos da tentativa. Caso não possa avaliar a resposta, cancele e ofereça a ficha em papel. Não delegue a confirmação ao próprio colaborador.
O JSON inclui presencial.desafio, operador, declaração e horários. O PDF separa a presença declarada do atestado técnico. Não há gravação de áudio. A aplicação não verifica a fala, não identifica quem tocou na tela e não impede declarações falsas. O modo padrão ainda correlaciona AUTH por rosto e janela temporal. Não é prova automática de vida. O modo strict da atualização 03 permanece condicionado ao emissor externo compatível. Não habilite strict com o webhook nativo isolado.

## 4. Assinatura criptográfica institucional
Sem EPI_PDF_EMPRESA_ID as novas fichas continuam com o aceite eletrônico existente, sem assinatura digital do arquivo. Na Vercel, selecione apenas o ambiente correto e cadastre as quatro variáveis privadas de servidor. Publique novamente após configurar.

| Variável | Valor |
|---|---|
| EPI_PDF_EMPRESA_ID | ID exato da empresa autorizada a usar o certificado. Uma empresa por configuração. |
| EPI_PDF_PFX_BASE64 | Arquivo PKCS#12 (.pfx ou .p12) em Base64, sem prefixo, em uma linha |
| EPI_PDF_PFX_PASSWORD | Senha do arquivo |
| EPI_PDF_CERT_SHA256 | Impressão digital SHA-256 do certificado final, com ou sem dois-pontos. Não use o hash do arquivo PFX. |

NEXTAUTH_URL deve iniciar com https://. Mantenha os demais segredos. Use certificado RSA de assinatura com chave de pelo menos 2048 bits e uma única chave privada cifrada no PFX. Não envie certificado privado ou senha pelo chat. Não adicione ao Git, logs, código ou variáveis públicas. O serviço precisa de autorização para usar a chave. Avalie a custódia e o uso de um serviço de assinatura dedicado antes de colocar o certificado real no servidor.

### Preparação local opcional no Windows PowerShell
Use uma máquina autorizada, com histórico e sincronização da área de transferência desativados. Selecione o arquivo local fora do repositório. Não cole a senha no comando.

    $caminho = (Resolve-Path 'C:\seguro\empresa.pfx').Path
    $cert = Get-PfxCertificate -FilePath $caminho
    $cert.Subject
    $alg = [System.Security.Cryptography.SHA256]::Create()
    [BitConverter]::ToString($alg.ComputeHash($cert.RawData)).Replace('-','')
    $alg.Dispose()

Confirme a titularidade e compare a impressão digital com a fornecida pelo responsável. Para copiar o conteúdo Base64 no campo privado da Vercel, execute localmente:

    Set-Clipboard -Value ([Convert]::ToBase64String([IO.File]::ReadAllBytes($caminho)))

Limpe a área de transferência imediatamente após inserir o valor:

    Set-Clipboard -Value ' '

Se o certificado estiver inválido, vencido ou ausente com a empresa habilitada, a confirmação eletrônica falha. Não se grava assinatura parcial. A entrega física pode já constar no estoque. Não repita a entrega para tentar assinar.
O arquivo recebe assinatura PDF CMS destacada com SHA-256 e é arquivado na mesma transação da assinatura eletrônica. O certificado é do emissor. O trabalhador confirma o recebimento por outro mecanismo. Não há validação online de revogação, cadeia de confiança, carimbo do tempo ou homologação de perfil ICP-Brasil. Não classifique como assinatura qualificada do trabalhador. Fichas antigas e papel não recebem assinatura retroativa.

## 5. Testes antes de publicar
1. Confira que uma pendência sem anexo pode ser desfeita. Confira que uma ficha assinada não exibe Excluir ou Desfazer e não gera movimentação de estoque ao tentar ação antiga.
2. Cancele uma conferência e verifique a pendência. Teste resposta correta e confira operador, desafio e horários no histórico e no JSON.
3. Em homologação, configure certificado de teste. Confira a impressão e o SHA-256 do arquivo em arquivoPDF no JSON. Baixe duas vezes e compare Get-FileHash. Confira o painel de assinaturas de um leitor PDF. O QR verifica o registro, não os bytes do arquivo.
4. Em homologação, teste senha incorreta e confirme que a assinatura eletrônica foi impedida. Volte à credencial válida e reabra a ficha.
5. Valide isolamento entre empresas, permissões do banco, backup e recuperação. Se necessário, reverta a publicação mantendo a tabela e os gatilhos. Versões antigas não sabem servir o original arquivado.
