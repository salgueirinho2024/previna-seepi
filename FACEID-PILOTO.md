> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# FaceID experimental
1. Execute npm install (atualiza package-lock.json), npx prisma db push e npm run build.
2. Configure EPI_SIGNATURE_SECRET com chave aleatória de 32 bytes ou mais e EPI_FACE_PILOT=true em ambiente de teste HTTPS.
3. No perfil do colaborador, administrador cadastra PIN, depois ativa câmera e cadastra rosto. Na ficha, teste reconhecimento com PIN e piscada.
4. Modelos são carregados do jsDelivr, versão fixa; para produção hospede localmente e revise licenças dos modelos.

O vetor facial é cifrado AES-GCM no servidor. A comparação ocorre no servidor, mas a captura e piscada ocorrem no cliente e podem ser forjadas. O desafio descartável não comprova a origem da captura. Não há assinatura biométrica habilitada: o teste não altera a ficha. PIN continua disponível separadamente. Não use dados reais antes de avaliação LGPD, revisão de segurança e testes. Não foi possível executar npm/build neste ambiente (Node indisponível). Dependências e modelos não foram verificados em execução. O limiar facial é experimental e não calibrado. Não há fluxo de exclusão/revogação biométrica neste piloto.
