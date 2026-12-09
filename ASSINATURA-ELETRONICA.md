> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Protótipo de assinatura eletrônica por PIN
Não é reconhecimento facial, assinatura ICP-Brasil ou garantia de validade jurídica.
1. Configure EPI_SIGNATURE_SECRET com `openssl rand -hex 32` no ambiente local e Vercel. Preserve a chave em backup seguro.
2. Em ambiente de teste, faça backup do banco e execute `npm ci`, `npx prisma db push`, `npm run build`.
3. Como administrador, abra o perfil do colaborador, confira a identidade e permita que ele escolha um PIN individual em sigilo.
4. Abra uma ficha individual de entrega pendente, confira os itens, aceite o termo e digite o PIN. Imprima pelo navegador para salvar PDF.
5. Teste PIN errado, isolamento entre empresas, assinatura duplicada, tentativas de exclusão e impressão.
Limitações: sem reconhecimento facial, prova de vida, QR, verificador público, recuperação de PIN ou auditoria independente. O PIN é uma credencial compartilhável e o operador controla o dispositivo. O selo HMAC é interno, não certificado digital. A proteção de exclusão no aplicativo não substitui controles no banco, backups e trilha imutável. A ficha original fica no payload; dados cadastrais atuais podem mudar. Não usar em produção antes de revisão de segurança e jurídica. Não houve teste de integração com banco ou navegador.

6. Aplique também `prisma/sql/proteger-assinaturas.sql` no SQL Editor após atualizar o schema. O gatilho protege a linha de entrega, inclusive exclusões em cascata; não protege todos os dados relacionados.
