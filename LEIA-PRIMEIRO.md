# Assinatura por entrega • piloto
Esta atualização substitui as instruções anteriores que limitavam a câmera ao diagnóstico.
Mantenha as chaves e os dados existentes. Confira EPI_SIGNATURE_SECRET (mínimo 32 caracteres), EPI_FACEIO_ENABLED=true, EPI_FACEIO_EMPRESA_ID, NEXT_PUBLIC_FACEIO_PUBLIC_ID, FACEIO_API_KEY, FACEIO_WEBHOOK_TOKEN e EPI_FACEIO_STORAGE_KEY. A base com prisma/sql/faceio.sql já aplicado dispensa novas colunas para esta atualização. Não substitua chaves existentes.
Configure https://epi.previna-se.site/api/faceio/webhook para ENROLL e AUTH na aplicação FACEIO. Publique na Vercel. Teste com uma conta de homologação e câmera real.
1. No colaborador, cadastre PIN e conclua o vínculo FACEIO. Um cadastro só no fornecedor não basta.
2. Abra a solicitação entregue, clique em Abrir ficha e assinar. Confira itens, digite o PIN do Previna-se, marque o aceite e clique em Assinar por facial + PIN.
3. Confira o método no PDF e consulte o QR. Abra uma segunda entrega e verifique que continua pendente. Após cancelamento, aguarde até dois minutos.
4. PIN avulso e papel continuam disponíveis. Apenas a opção facial exige câmera.
O webhook confirma identidade na janela da tentativa e não contém o número da entrega. O servidor vincula a tentativa à ficha conferida e ao operador. Eventos atrasados ou duplicados de outra sessão do mesmo rosto podem coincidir com a janela. Use aplicação dedicada e valide essa limitação antes de uso operacional. Não há certificação de prova de vida nesta atualização.
