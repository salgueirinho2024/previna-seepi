# Checklist por requisito

Verde indica teste local no escopo indicado. Amarelo indica implementação ou minuta com validação pendente. Vermelho indica lacuna total ou parcial. O relatório de testes delimita o alcance.

| Nº | Requisito | Situação | Alcance ou pendência |
|---|---|---|---|
| 1 | Revisar integralmente o motor de reconhecimento facial. | 🔴 | Homologar câmeras e identidades reais |
| 2 | Melhorar a qualidade da captura pela câmera. | 🟡 | Homologar câmeras e identidades reais |
| 3 | Implementar captura automática quando o rosto estiver em condições adequadas. | 🟡 | Homologar câmeras e identidades reais |
| 4 | Melhorar o funcionamento em celulares, computadores e tablets. | 🟡 | Homologar câmeras e identidades reais |
| 5 | Identificar problemas de iluminação, distância e enquadramento. | 🟡 | Homologar câmeras e identidades reais |
| 6 | Bloquear capturas com múltiplos rostos. | 🟡 | Homologar câmeras e identidades reais |
| 7 | Validar a compatibilidade facial no servidor. | 🟡 | Homologar câmeras e identidades reais |
| 8 | Impedir o cadastro do mesmo rosto em colaboradores diferentes da mesma empresa. | 🟡 | Homologar câmeras e identidades reais |
| 9 | Impedir a assinatura por pessoas não autorizadas. | 🟡 | Homologar câmeras e identidades reais |
| 10 | Implementar bloqueio temporário após cinco tentativas incorretas. | 🟢 | Bloqueio simulado no teste de rota |
| 11 | Garantir a criptografia AES-256-GCM dos dados biométricos. | 🟢 | Ensaio local, ver TESTES.md |
| 12 | Proteger as chaves de criptografia e implementar possibilidade de rotação. | 🟡 | Homologar câmeras e identidades reais |
| 13 | Garantir que os dados biométricos não sejam expostos ao navegador ou em APIs públicas. | 🟡 | Homologar câmeras e identidades reais |
| 14 | Revisar permissões para cadastrar, substituir e excluir biometrias. | 🟡 | Homologar câmeras e identidades reais |
| 15 | Revisar a implementação do MiniFASNet V2. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 16 | Integrar o MiniFASNet V1SE como modelo complementar. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 17 | Validar o pré-processamento das imagens de acordo com cada modelo. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 18 | Calibrar os limites de aprovação com testes reais. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 19 | Garantir que a biometria e a análise antifraude utilizem as mesmas capturas. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 20 | Implementar proteção contra fotografias impressas. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 21 | Implementar proteção contra fotografias exibidas em celulares. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 22 | Implementar proteção contra reprodução de vídeos. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 23 | Reforçar a proteção contra máscaras e manipulações faciais. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 24 | Reforçar a proteção contra deepfakes. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 25 | Reforçar a proteção contra câmeras virtuais e injeção de imagens. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 26 | Implementar desafios de sessão únicos, com expiração e uso único. | 🟢 | Ensaio local, ver TESTES.md |
| 27 | Impedir reutilização de capturas e requisições anteriores. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 28 | Impedir que alterações no JavaScript do navegador autorizem uma assinatura indevida. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 29 | Bloquear a assinatura quando o motor antifraude estiver indisponível. | 🟡 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 30 | Validar a integridade dos arquivos ONNX por SHA-256. | 🟢 | Ensaio local, ver TESTES.md |
| 31 | Verificar o licenciamento comercial dos modelos, pesos e bibliotecas. | 🔴 | Faltam ensaios físicos, paridade dos pesos ou validação independente |
| 32 | Integrar os dois modelos MiniFASNet. | 🔴 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 33 | Exibir pontuação de similaridade facial. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 34 | Exibir pontuação individual de cada modelo antifraude. | 🔴 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 35 | Mostrar o motivo exato de cada rejeição. | 🔴 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 36 | Diferenciar falha de qualidade, identidade incompatível e fraude detectada. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 37 | Registrar o tempo de processamento. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 38 | Salvar o histórico dos testes no Neon. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 39 | Permitir filtros por data, modalidade, dispositivo e resultado. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 40 | Permitir excluir ou invalidar testes classificados incorretamente, mantendo auditoria. | 🟢 | Ensaio local, ver TESTES.md |
| 41 | Criar dashboard de desempenho biométrico. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 42 | Calcular corretamente FAR, FRR, APCER e BPCER. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 43 | Separar falhas de aquisição das falhas de reconhecimento. | 🟢 | Ensaio local, ver TESTES.md |
| 44 | Informar a quantidade de amostras utilizadas em cada indicador. | 🟢 | Ensaio local, ver TESTES.md |
| 45 | Exportar resultados em JSON, CSV e PDF. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 46 | Gerar relatório técnico dos testes. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 47 | Restringir o laboratório aos administradores autorizados. | 🟢 | Ensaio local, ver TESTES.md |
| 48 | Garantir que os testes não gerem assinaturas reais. | 🟡 | V1SE ausente. Validar rótulos, motivos e interface em campo |
| 49 | Revisar o fluxo completo de assinatura facial. | 🔴 | Confirmar fluxo facial físico e PIN em Preview |
| 50 | Manter a assinatura por PIN como alternativa. | 🟢 | Ensaio local, ver TESTES.md |
| 51 | Manter a opção de assinatura em papel. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 52 | Vincular a assinatura ao colaborador correto. | 🟢 | Ensaio local, ver TESTES.md |
| 53 | Vincular a assinatura exclusivamente à entrega correspondente. | 🟢 | Ensaio local, ver TESTES.md |
| 54 | Exibir os EPIs, quantidades e respectivos CAs antes da confirmação. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 55 | Registrar a manifestação de vontade do colaborador. | 🟢 | Ensaio local, ver TESTES.md |
| 56 | Impedir alterações na entrega durante a assinatura. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 57 | Registrar data e hora confiáveis no servidor. | 🟢 | Ensaio local, ver TESTES.md |
| 58 | Registrar endereço IP e informações disponíveis do dispositivo. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 59 | Registrar o operador responsável pela entrega. | 🟢 | Ensaio local, ver TESTES.md |
| 60 | Registrar empresa, CNPJ e unidade. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 61 | Registrar a versão dos termos apresentados ao colaborador. | 🟢 | Ensaio local, ver TESTES.md |
| 62 | Registrar a versão do motor biométrico utilizado. | 🟡 | Confirmar fluxo facial físico e PIN em Preview |
| 63 | Gerar identificador único para cada assinatura. | 🟢 | Ensaio local, ver TESTES.md |
| 64 | Impedir assinaturas duplicadas. | 🟢 | Ensaio local, ver TESTES.md |
| 65 | Impedir reutilização de uma assinatura em outra entrega. | 🟢 | Ensaio local, ver TESTES.md |
| 66 | Garantir consistência transacional no banco de dados. | 🟢 | Ensaio local, ver TESTES.md |
| 67 | Implementar tratamento seguro de requisições simultâneas. | 🟢 | Ensaio local, ver TESTES.md |
| 68 | Gerar ficha de EPI definitiva após a assinatura. | 🟢 | Ensaio local, ver TESTES.md |
| 69 | Calcular SHA-256 do arquivo PDF definitivo. | 🟢 | Ensaio local, ver TESTES.md |
| 70 | Vincular o hash do PDF ao registro de evidências. | 🟢 | Ensaio local, ver TESTES.md |
| 71 | Gerar selo criptográfico verificável. | 🟢 | Ensaio local, ver TESTES.md |
| 72 | Armazenar o PDF original de forma protegida contra alterações. | 🟢 | Ensaio local, ver TESTES.md |
| 73 | Implementar armazenamento persistente compatível com a Vercel. | 🟡 | Conferir históricos e emissão na infraestrutura real |
| 74 | Garantir que o PDF baixado posteriormente seja o mesmo documento original. | 🟢 | Ensaio local, ver TESTES.md |
| 75 | Impedir alterações silenciosas em documentos assinados. | 🟢 | Ensaio local, ver TESTES.md |
| 76 | Implementar versionamento documental. | 🔴 | Conferir históricos e emissão na infraestrutura real |
| 77 | Permitir correções por cancelamento ou retificação auditável, preservando o original. | 🟢 | Ensaio local, ver TESTES.md |
| 78 | Gerar QR Code de autenticidade. | 🟡 | Conferir históricos e emissão na infraestrutura real |
| 79 | Criar código único de validação. | 🟢 | Ensaio local, ver TESTES.md |
| 80 | Permitir validação pública do documento. | 🟢 | Ensaio local, ver TESTES.md |
| 81 | Permitir conferir a integridade de um PDF enviado pelo usuário. | 🟡 | Conferir históricos e emissão na infraestrutura real |
| 82 | Proteger os dados pessoais exibidos na consulta pública. | 🟢 | Ensaio local, ver TESTES.md |
| 83 | Avaliar integração opcional com autoridade de carimbo do tempo. | 🟡 | Conferir históricos e emissão na infraestrutura real |
| 84 | Diferenciar horário interno do servidor de carimbo de tempo confiável externo. | 🟡 | Conferir históricos e emissão na infraestrutura real |
| 85 | Criar trilha de auditoria centralizada. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 86 | Registrar eventos de cadastro biométrico. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 87 | Registrar alterações e exclusões autorizadas. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 88 | Registrar tentativas de assinatura. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 89 | Registrar tentativas de fraude. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 90 | Registrar emissão e validação de documentos. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 91 | Registrar alterações administrativas. | 🔴 | Cobertura de eventos e ancoragem externa incompletas |
| 92 | Encadear criptograficamente os registros de auditoria. | 🟢 | Ensaio local, ver TESTES.md |
| 93 | Implementar HMAC-SHA256 ou assinatura criptográfica adequada. | 🟢 | Ensaio local, ver TESTES.md |
| 94 | Proteger as chaves utilizadas na auditoria. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 95 | Implementar verificação da integridade do histórico. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 96 | Proteger os registros contra alterações e exclusões não autorizadas. | 🟢 | Ensaio local, ver TESTES.md |
| 97 | Implementar mecanismos para detectar adulterações privilegiadas. | 🔴 | Cobertura de eventos e ancoragem externa incompletas |
| 98 | Criar painel administrativo de auditoria. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 99 | Permitir exportação de relatórios de auditoria. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 100 | Implementar alertas de atividades suspeitas. | 🟡 | Cobertura de eventos e ancoragem externa incompletas |
| 101 | Revisar autenticação e autorização. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 102 | Revisar todas as rotas de API. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 103 | Implementar controle de acesso baseado em funções. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 104 | Garantir isolamento entre empresas em todas as consultas. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 105 | Prevenir acesso indevido por alteração de identificadores. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 106 | Implementar rate limiting persistente. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 107 | Revisar proteção contra SQL Injection. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 108 | Revisar proteção contra XSS. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 109 | Revisar proteção contra CSRF. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 110 | Revisar proteção contra ataques de força bruta. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 111 | Revisar segurança dos cookies e sessões. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 112 | Implementar cabeçalhos HTTP de segurança. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 113 | Revisar variáveis de ambiente. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 114 | Impedir exposição de tokens e senhas. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 115 | Revisar dependências vulneráveis. | 🟢 | Ensaio local, ver TESTES.md |
| 116 | Corrigir vulnerabilidades críticas e altas. | 🟢 | Ensaio local, ver TESTES.md |
| 117 | Revisar permissões do banco Neon. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 118 | Separar permissões administrativas e operacionais. | 🔴 | Revisão independente e privilégios do ambiente pendentes |
| 119 | Implementar backup e procedimento de recuperação. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 120 | Testar a restauração dos backups. | 🟢 | Cópia física local, sem Neon |
| 121 | Implementar logs de erros sem exposição de dados sensíveis. | 🟡 | Revisão independente e privilégios do ambiente pendentes |
| 122 | Aviso de privacidade específico para biometria. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 123 | Política de tratamento de dados pessoais. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 124 | Documentação da base legal aplicável aos dados biométricos. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 125 | Registro das operações de tratamento. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 126 | Modelo de Relatório de Impacto à Proteção de Dados Pessoais. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 127 | Política de retenção e descarte. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 128 | Procedimento de atendimento aos direitos dos titulares. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 129 | Procedimento de resposta a incidentes. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 130 | Documentação das responsabilidades de controlador e operador. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 131 | Termos de utilização da assinatura eletrônica. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 132 | Alternativa não biométrica para o colaborador. | 🟢 | Ensaio local, ver TESTES.md |
| 133 | Registro de ciência dos termos. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 134 | Modelo de contrato de tratamento de dados para empresas clientes. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 135 | Documentação técnica sobre a integridade e autenticidade das assinaturas. | 🟡 | Minuta sujeita a aprovação do controlador e jurídico |
| 136 | Disponibilizar comprovante individual da entrega. | 🟢 | Ensaio local, ver TESTES.md |
| 137 | Permitir baixar a ficha assinada. | 🟢 | Ensaio local, ver TESTES.md |
| 138 | Permitir acesso seguro ao documento. | 🟢 | Ensaio local, ver TESTES.md |
| 139 | Disponibilizar QR Code de autenticidade. | 🟡 | Validar entrega externa e destinatário |
| 140 | Implementar envio por e-mail quando configurado. | 🟡 | Validar entrega externa e destinatário |
| 141 | Permitir compartilhamento pelo WhatsApp sem exposição indevida dos dados. | 🟡 | Validar entrega externa e destinatário |
| 142 | Registrar a disponibilização do comprovante. | 🟢 | Ensaio local, ver TESTES.md |
| 143 | Layout premium e profissional. | 🔴 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 144 | Glassmorphism. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 145 | Elementos flutuantes. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 146 | Microanimações suaves. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 147 | Ícones Lucide. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 148 | Logotipo oficial do Previna-Se. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 149 | Responsividade completa. | 🔴 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 150 | Dashboard moderno. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 151 | Indicadores de segurança. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 152 | Modal de assinatura facial flutuante. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 153 | Malha facial animada em tempo real. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 154 | Indicadores de enquadramento e iluminação. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 155 | Animação de processamento biométrico. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 156 | Confirmação visual da assinatura. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 157 | Mensagens de erro claras e profissionais. | 🟡 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 158 | Acessibilidade e facilidade de utilização. | 🔴 | Revisão visual parcial, testar dispositivos e acessibilidade |
| 159 | Cadastro de empresas. | 🟡 | Falta ensaio funcional completo por perfil |
| 160 | Cadastro de unidades. | 🟡 | Falta ensaio funcional completo por perfil |
| 161 | Cadastro de colaboradores. | 🟡 | Falta ensaio funcional completo por perfil |
| 162 | Cadastro de EPIs. | 🟡 | Falta ensaio funcional completo por perfil |
| 163 | Controle de estoque. | 🟡 | Falta ensaio funcional completo por perfil |
| 164 | Entregas e devoluções. | 🟡 | Falta ensaio funcional completo por perfil |
| 165 | Solicitações de EPIs. | 🟡 | Falta ensaio funcional completo por perfil |
| 166 | Controle de validade. | 🟡 | Falta ensaio funcional completo por perfil |
| 167 | Alertas de vencimento. | 🟡 | Falta ensaio funcional completo por perfil |
| 168 | Relatórios individuais. | 🟡 | Falta ensaio funcional completo por perfil |
| 169 | Fichas por entrega. | 🟡 | Falta ensaio funcional completo por perfil |
| 170 | Anexação de fichas assinadas manualmente. | 🟡 | Falta ensaio funcional completo por perfil |
| 171 | Gestão de treinamentos. | 🟡 | Falta ensaio funcional completo por perfil |
| 172 | Emissão de certificados. | 🟡 | Falta ensaio funcional completo por perfil |
| 173 | Vinculação de treinamentos em lote. | 🟡 | Falta ensaio funcional completo por perfil |
| 174 | Gestão de usuários e permissões. | 🔴 | Falta ensaio funcional completo por perfil |
| 175 | Dashboard e indicadores. | 🟡 | Falta ensaio funcional completo por perfil |
| 176 | Funcionamento de todas as rotas e botões. | 🔴 | Falta ensaio funcional completo por perfil |
| 177 | Criar todas as migrações necessárias. | 🟡 | Homologar na conta do cliente |
| 178 | Preservar os registros existentes. | 🟡 | Homologar na conta do cliente |
| 179 | Preservar assinaturas anteriores. | 🟡 | Homologar na conta do cliente |
| 180 | Criar procedimento de rollback. | 🟡 | Homologar na conta do cliente |
| 181 | Documentar todas as variáveis de ambiente. | 🟡 | Homologar na conta do cliente |
| 182 | Atualizar o arquivo `.env.example`. | 🟢 | Ensaio local, ver TESTES.md |
| 183 | Não incluir credenciais reais no código. | 🟡 | Homologar na conta do cliente |
| 184 | Configurar corretamente os arquivos dos modelos ONNX. | 🟡 | Homologar na conta do cliente |
| 185 | Garantir compatibilidade com o runtime Node.js da Vercel. | 🟡 | Homologar na conta do cliente |
| 186 | Verificar limites de memória, armazenamento e execução. | 🔴 | Homologar na conta do cliente |
| 187 | Preparar implantação em ambiente de homologação. | 🟡 | Homologar na conta do cliente |
| 188 | Não publicar diretamente em produção sem minha autorização. | 🟢 | Nenhum deploy executado |
