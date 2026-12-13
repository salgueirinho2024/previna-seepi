# Relatório de homologação local e prontidão

13/12/2026 · Linux x64 · Node 24.24 · Next 16.5.1 · Prisma 5.22 · PostgreSQL 19 local descartável. Dados sintéticos. O projeto veio em ZIP sem repositório remoto configurado. Nenhum deploy ou contato com banco do cliente.

## Verificações executadas

- Instalação limpa com ONNXRUNTIME_NODE_INSTALL_CUDA=skip, lint ESLint com regras básicas do projeto, prisma validate, npm run typecheck, npm run build e npm audit local do lockfile. Zero alertas na última consulta. O ESLint 9 emite aviso de depreciação. A instalação padrão tentou obter CUDA e falhou. Use a variável de build indicada no guia.
- 23 testes unitários aprovados. Incluem comparação simulada, duplicidade, bloqueio na quinta falha, alteração de quantidade, reuso de sessão, PIN, AES-GCM, validação de hash, selos, horários, isolamento, métricas e provedores desativados. Testes antigos de sucesso FACEIO/Didit foram substituídos por asserções de desativação. O teste V2 usou ONNX real em CPU com entrada artificial, sem inferência de precisão.
- Uma suíte HTTP integrada aprovada contra Next de produção e PostgreSQL local, com sessões de teste assinadas, duas empresas e solicitações concorrentes. Exercitou isolamento, termo divergente, duas assinaturas por PIN simultâneas com uma efetivada, leitura idêntica duas vezes, relatório, QR via rota pública, gatilhos, conferência HMAC, código de uso único, cancelamento, perda de permissão, invalidação de teste e câmera sem rosto com JPEG sintético e sessão consumida. Quinze páginas autenticadas responderam, sem automatizar cliques ou provar a renderização em navegadores. O login por senha não foi ensaiado de ponta a ponta.
- Banco vazio criado com db push e SQL de proteção e migração aplicados. O ensaio não representa uma atualização sobre uma cópia real de produção. Banco parado, pasta de dados copiada para outro diretório, cópia iniciada e SHA-256 do PDF recalculado. Duas empresas e 13 eventos encontrados. Scripts criptografados de backup e recuperação Neon não ensaiados.
- Rastreamento local de dependências por rota indicou cerca de 117–118 MB nas rotas biométricas após retirar CUDA. Não é medição de memória, tamanho final na Vercel ou latência em celular.

Reprodução da suíte após o build em Linux com banco **vazio descartável** em loopback e DATABASE_URL exportada, usando `bash tests/run-local.sh`. A suíte cria registros e gatilhos. Nunca conectar esse comando por túnel ao banco real. Consulte execucao.txt para a saída local.

## JSON do laboratório

Foi analisado laboratorio-biometrico (1).json de 13/12, com dez tentativas. Quatro rotuladas real, das quais três falharam em qualidade e uma foi aceita. Duas screen não chegaram a uma conclusão PAD. Quatro other incluíam uma falha de aquisição, duas aceitações e uma recusa pelo PAD com identidade compatível. Como houve relato de rótulo incorreto, separar as quatro até confirmação. Não atribuir essas aceitações a impostores nem contar as fotos como fraude bloqueada pelo modelo. Não foram importados dados antigos automaticamente. Não há precisão ou taxa comercial demonstrada.

A distância máxima é menor quando a identidade é mais semelhante. FAR e FRR no painel medem decisões da comparação entre tentativas adquiridas com identidade avaliada. Não representam a taxa ponta a ponta. BPCER usa apresentações genuínas avaliadas pelo PAD, inclusive outras pessoas reais. APCER é separado entre impressão, tela e vídeo avaliados. Falhas de aquisição são mostradas sobre os testes válidos. Registros invalidados saem dos denominadores. Sem amostra não equivale a zero erros. Erros técnicos anteriores à criação do teste não são persistidos.

## Protocolo pendente e liberação

1. Identifique voluntários autorizados por códigos. Registre dispositivo, versão, perfil de luz, modalidade, referência correta e avaliador. Use participantes diversos e conjuntos distintos para calibração e validação. Defina metas, amostra e critérios de interrupção antes de iniciar.
2. No laboratório, repita por pessoa e dispositivo em iOS, Android, tablet e computador. Compare a própria referência e outra referência autorizada. Inclua ausência de rosto, duas pessoas, baixa luz, foto impressa, tela e vídeo. Use testes especializados independentes para máscaras, deepfakes e injeção. Não faça ensaios de fraude em entregas reais.
3. Exporte resultados por classe. Confira inconsistências, motivos, FRR/FAR, APCER por apresentação, BPCER, falhas técnicas, intervalos de confiança e latências. Não reclassifique com base no resultado do motor. Se houver aceitação indevida, interrompa a liberação e preserve evidências.
4. Em Preview valide cadastro, troca e remoção, login, bloqueios, estoque antes e após entrega/devolução, anexos, troca periódica, lote de treinamentos, certificados, relatórios, todos os botões e acessibilidade. Confira QR com câmera física, download e alteração de cópia, envio de teste sem dados reais, histórico antigo e recuperação. Meça concorrência, consumo e custo.

**Decisão atual** — somente homologação. Exigir análise jurídica, política efetiva de retenção, homologação de pessoas e dispositivos, procedência dos pesos, validação do V1SE, revisão independente de segurança e controles operacionais do Neon e Vercel antes de oferecer biometria comercial. A aplicação ainda não garante proteção contra manipulações avançadas nem integridade diante do administrador com todas as chaves.
