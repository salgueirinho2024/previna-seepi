# Segurança, biometria e continuidade

## Achados e resposta

| Achado no pacote recebido | Tratamento nesta versão | Verificação residual |
|---|---|---|
| Conexão persistida e senha fixa do seed | Arquivo excluído, ignore e variável para seed | Rotacionar o segredo exposto, revisar histórico e contas demo |
| Edição do colaborador recebia o objeto completo no cliente | Seleção só dos campos editáveis, validação de unidade e setor da mesma empresa | Conferir todas as telas e exportações com duas empresas reais de teste |
| Provedor local excluía PIN e PAD era opcional | PIN independente, PAD obrigatório no início e conclusão | Testar falha de câmera e indisponibilidade em Preview |
| Perfil de acesso no JWT podia envelhecer | Releitura do vínculo e papel, sessões de oito horas | Revogação integral por dispositivo pendente |
| PDFs novos não tinham arquivo garantido nos dois fluxos | Escrita na transação, hash dos bytes e HMAC contextual, gatilhos de proteção | Validar privilégios e restauração Neon |
| Auditoria sem cadeia | HMAC por empresa com serialização, painel e alertas | Ancoragem externa, validação de prefixos históricos e monitoramento externo pendentes |
| Dependências tar e postcss-selector-parser | Overrides e lockfile atualizado | Repetir npm audit a cada build e testar compatibilidade das versões forçadas |
| Abusos de autenticação | Limites persistentes de login, câmera, laboratório, PIN e resgate | Limites distribuídos por origem, cadastro público e análise de abuso ainda precisam de revisão |

Auditoria de escopo limitado. A verificação de origem nas rotas modificadas, Prisma parametrizado, CSP parcial, cabeçalhos, validação do CNPJ e senhas novas de 12 caracteres reduzem riscos específicos. Cookies seguem NextAuth. Não há laudo de ausência de SQL injection, XSS, CSRF, falhas de isolamento ou vulnerabilidades desconhecidas. Não registrar corpos de requisição, PIN, tokens, imagens ou URLs completas de conexão no monitoramento. A aplicação restringe logs Prisma em produção. Revisar também os logs do provedor.

## Motor local

A câmera captura cinco JPEG de 320 × 320 com enquadramento quadrado. O cliente orienta pela luminosidade e pontos faciais. O servidor repete a detecção de um rosto, verifica posição e luz global entre 42 e 220, compara vetores de 128 dimensões com distância euclidiana menor que 0,49 e aplica PAD nos mesmos JPEG. A média dos quadros 1, 3 e 5 é protegida por AES-256-GCM com contexto de empresa e pessoa. Na inclusão, o bloqueio da empresa serializa a busca de possíveis duplicidades entre referências locais. O custo cresce com o número de pessoas. Avaliar carga e falsos bloqueios antes de ampliar.

Sessão frontal vinculada ao operador, ao aceite e à ficha, expiração de 120 segundos e consumo por atualização condicional. A quinta falha facial contabilizada bloqueia por 15 minutos. Falhas técnicas e requisições rejeitadas antes da análise têm caminhos distintos. A recusa de PIN bloqueia por um minuto. Os resumos dos JPEG evitam repetição byte a byte até a limpeza, sem comprovar origem da câmera. Processamento iniciado pelo navegador continua sujeito a conteúdo sintético e aparelhos comprometidos. Supervisão presencial é necessária no piloto.

PAD V2 usa fator 2,7 e V1SE opcional usa 4, ambos em BGR planar float32 0–255, 80 × 80, classe 1 após softmax e mínimo experimental de 0,90 por quadro. V1SE ausente no pacote. Se ativado sem arquivo e hash corretos, a tentativa falha. A convenção deve ser comparada à conversão de cada peso, inclusive recorte e interpolação. Confira a procedência do V2 antes de confiar no hash inicial. Comparar com imagens autorizadas e resultados independentes do modelo original. Esses valores não foram calibrados para esta população.

Referência [Silent Face Anti Spoofing](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing) com código sob Apache 2.0. A autorização sobre os pesos convertidos, bases de treinamento e uso comercial dos modelos de reconhecimento permanece sem prova. Arquivar procedência, licença, hashes e avisos de cada artefato. Revisar também os termos de face-api, TensorFlow.js, sharp, ONNX Runtime, jsPDF, QR e binários redistribuídos. A versão não certifica presença nem garante bloqueio de fotos, vídeos, máscaras, deepfakes ou câmeras virtuais.

## Chaves e integridade

A assinatura contém um retrato dos itens e termo, versão, operador, método, data do servidor, identificador aleatório e dados disponíveis do dispositivo. IP pode estar ausente e cabeçalhos não provam identidade. O QR aponta ao SHA-256 do registro. O PDF recebe hash próprio depois de pronto, com HMAC sobre empresa, entrega, digest e hash dos bytes. Relatório de evidências é outra emissão. O original permanece inalterado. Históricos sem arquivo autêntico não recebem retroativamente essa garantia. O HMAC é simétrico e depende do detentor da chave. Para tempo externo avaliar TSA RFC 3161, protocolo de validação, custo, renovação e retenção de tokens. Nada disso está ativo.

A cadeia HMAC cobre os campos de evento, data e selo anterior. Os registros antigos sem selo não ganham garantia retroativa. Salve regularmente o último selo em repositório externo independente. Sem âncora, exclusão privilegiada do fim da cadeia pode passar despercebida. O painel carrega a cadeia inteira e os alertas são internos. Consultas públicas válidas são registradas até 12 por hora por código. O acesso ao QR é público, o PDF exige autorização ou código único.

Para rotação, congele cadastros, faça backup, mova a chave atual para EPI_LOCAL_PREVIOUS_KEY e configure a nova em EPI_LOCAL_STORAGE_KEY. Com as variáveis exportadas no terminal execute `npx tsx scripts/rotate.ts` e depois `npx tsx scripts/rotate.ts --apply`. Confirme novamente sem a chave anterior em cópia isolada. A regravação é por pessoa, preserva ambas as chaves durante falhas e invalida desafios. Guarde a antiga isolada para restaurar backups. Não altere as chaves de auditoria e assinatura sem migrar o verificador. Rotação não ensaiada no Neon.

## Backup e rollback

Use pg_dump e pg_restore compatíveis com o servidor, age e conexão direta protegida. Exporte BACKUP_DATABASE_URL e AGE_RECIPIENT em terminal seguro. Execute `bash scripts/backup.sh` fora de diretório sincronizado, com caminho absoluto ao script. Guarde dump cifrado e checksum em destino separado, sem a chave. Segredos em cofre independente. Para restaurar, aponte RESTORE_EMPTY_URL a um banco vazio isolado e AGE_IDENTITY_FILE ao arquivo de chave age. Execute `bash scripts/restore.sh arquivo.dump.age` na pasta do backup. Reaplique os privilégios, valide contagens, hashes, auditoria e gatilhos antes de permitir acesso. Não use URLs reais em histórico compartilhado.

Em falha de implantação, suspenda escritas, preserve a nova cópia, reverta o Preview à versão estável e mantenha as tabelas aditivas. Não remova registros nem reative fornecedores antigos. Se houver novas assinaturas, bloqueie emissão pela versão anterior até conferir compatibilidade. Para corrupção restaure em outro banco, reconcilie diferenças sob revisão e só então troque a conexão. A restauração testada foi física e local. O pipeline pg_dump/age e os recursos de recuperação do Neon requerem ensaio próprio.
