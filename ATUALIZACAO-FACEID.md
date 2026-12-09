> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Atualização experimental
- Assinatura facial + PIN vinculada à entrega, com desafio de uso único vinculado à entrega e evidência de comparação no registro selado.
- QR local, sem serviço externo, e validação pública de SHA-256/HMAC sem divulgar dados pessoais.
- Ficha imprimível: usar Imprimir > Salvar como PDF. O registro original é exibido; dados cadastrais atuais podem divergir do registro original.
- Aplicar prisma db push e executar prisma/sql/proteger-assinaturas.sql no Neon de teste. Triggers não protegem contra administradores do banco e não substituem backup.
- Configurar NEXTAUTH_URL com URL pública HTTPS, EPI_SIGNATURE_SECRET com chave aleatória de pelo menos 32 caracteres e manter a chave para validar registros antigos. EPI_FACE_PILOT=true somente em teste.
- A prova de vida continua experimental no navegador: um cliente adulterado pode enviar um vetor diretamente. Não usar como prova de identidade robusta. PIN permanece alternativa. Não há certificação ICP-Brasil.
- LGPD: antes de produção, definir base legal para dados sensíveis, finalidade, retenção, acesso restrito, descarte e alternativa não biométrica; documentar avaliação de risco e informar titulares. Não alegar conformidade automática.
- Teste local do gerador QR executado. Build e testes integrados não executados: dependências indisponíveis no cache npm. Testar cadastro, PIN incorreto, rosto diferente, desafio repetido, entrega de outra empresa, dupla assinatura, QR e alteração do payload em ambiente de homologação.
