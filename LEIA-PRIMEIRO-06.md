# Previna-se EPI 06 • prova de vida automática opcional
Incremental sobre Proteção 04 com Horário de Brasília, ou 05. Já inclui a retirada do A1. Não envie certificados ou chaves. A atualização não cria uma conta, não compra verificações e não transfere cadastros do FACEIO. O modo Didit é uma alternativa por empresa, não um complemento do webhook FACEIO.

## 1. Se apareceu NETWORK_IO (7)
O widget FACEIO interrompeu uma conexão. Confira se a entrega já foi assinada antes de qualquer nova tentativa. Em caso de pendência, aguarde dois minutos desde o início, recarregue e teste outra conexão autorizada. Consulte https://status.faceio.net/. Se persistir, informe ao suporte do fornecedor horário, navegador e mensagem. Não compartilhe tokens, CPF ou imagens. A atualização melhora a mensagem, oferece reinício e registra falha de comunicação quando o servidor recebe o cancelamento. Não corrige uma indisponibilidade externa. Se a rede cair por completo, o cancelamento pode não chegar e a tentativa deve expirar.

## 2. Instalação
Preserve os demais arquivos. Antes do deploy, execute prisma/sql/didit-06.sql em uma branch de teste da mesma base usada pela aplicação. Ele adiciona DiditAttempt, sem alterar as entregas antigas. Repita no ambiente de destino após validar. Não use db push no lugar do SQL, que também instala um índice parcial. Execute npm ci, npm test e npm run build. Deixe DIDIT_EMPRESA_ID ausente para manter o FACEIO. Não configure A1.

## 3. Preparar o fornecedor em ambiente separado
Confirme custos, contrato, versão testada, suporte ao navegador usado, retenção da face de referência, local de tratamento, exclusão e hipótese legal com a empresa antes de capturar rostos. Atualize o aviso ao titular e o inventário. Mantenha a opção em papel e revisão humana. A troca de serviço exige novo cadastro supervisionado. Trate separadamente a exclusão no FACEIO se for descontinuado.
No console da Didit crie e publique dois fluxos com API de sessões V3.
- Cadastro de referência: verificação de usuário com prova de vida PASSIVE. Habilite bloqueio de duplicidade conforme a política da empresa e retenção de referência autorizada.
- Entrega: Biometric Authentication com PASSIVE e Face Match 1:1 contra o rosto armazenado do mesmo vendor_data. Exigir as duas etapas e decisão automática. Sem importação de sessão. Se o plano não liberar reutilização da referência, não habilite esta versão.
Autorize a origem HTTPS do portal para retorno. A aplicação envia o callback /didit/retorno/{id} e usa o fluxo hospedado em verify.didit.me. Não exige webhook adicional.
Variáveis privadas da Vercel, por ambiente:
- DIDIT_API_KEY = chave de servidor da aplicação Didit.
- DIDIT_ENROLL_WORKFLOW_ID = UUID do fluxo de cadastro.
- DIDIT_MATCH_WORKFLOW_ID = UUID distinto do fluxo de autenticação.
- DIDIT_EMPRESA_ID = ID interno da empresa de teste, habilitar por último.
Confirme NEXTAUTH_URL como origem HTTPS exata e mantenha EPI_SIGNATURE_SECRET. Publique novamente. Se faltar configuração com a empresa ativa, o sistema bloqueia a assinatura automática. Para reverter, remova DIDIT_EMPRESA_ID e publique novamente. Nenhum histórico é apagado.

## 4. Homologar
1. Administrador abre Colaboradores, confere a identidade, apresenta o aviso e seleciona Cadastrar rosto na Didit. A pessoa conclui a captura. No retorno, o administrador reconfere o nome e confirma pessoalmente o vínculo. Não deixe uma sessão administrativa sem supervisão.
2. Na ficha individual de uma entrega nova, confira o termo e os itens. O colaborador escolhe Aceitar e assinar com o rosto. Ao voltar, o servidor consulta a decisão diretamente na Didit. O status da URL não autoriza a assinatura. O navegador deve retornar na mesma sessão de login.
3. Após aprovação, confira o PDF, a auditoria e o JSON. Procure method DIDIT, audit.liveness provider_passive_approved, sessionId, source, challenge e decidedAt. A aplicação não persiste fotos, vídeos ou links de mídia da resposta. A referência do rosto deve vir do vínculo ativo ou de sessão anteriormente aprovada daquela mesma referência. Não há liberação por revisão manual. O prazo local é de dez minutos. Se houver sessão antiga não concluída, encerre-a no fornecedor ou aguarde expirar. Uma sessão já usada não pode ser redirecionada a outra entrega.
4. Confira recusa por outro rosto, cancelamento, alteração de quantidades, perda de conexão e tentativa duplicada. Dados sandbox são rejeitados pela rota e nunca devem assinar uma ficha. O teste automatizado usa respostas sintéticas. Para o ensaio positivo, use um ambiente isolado com aplicação live autorizada, ciente de possível cobrança.
5. Desativar vínculo revoga a autorização local. Para exclusão na Didit, siga o procedimento do fornecedor e documente o resultado. Defina retenção dos registros e backups antes de iniciar a operação.

## Limites
O resultado individual é uma decisão da API guardada no registro com HMAC. Não é um certificado assinado pela iBeta. O ensaio iBeta não certifica o Previna-se, o colaborador nem toda combinação de dispositivo e versão. Confirme a cobertura junto ao fornecedor. Esta implementação é uma integração para homologação, sem validação em conta real. Se campos como source_image_session_id, decision_trace, status_override, warnings, environment ou metadata não forem entregues no formato exigido, a assinatura fica bloqueada para revisão técnica.
Fontes:
https://docs.didit.me/sessions-api/create-session
https://docs.didit.me/sessions-api/retrieve-session
https://docs.didit.me/reference/data-models
https://www.ibeta.com/wp-content/uploads/2026/02/260104-Didit-PAD-Level-1-Confirmation-Letter-iOS.pdf
