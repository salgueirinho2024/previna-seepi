> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Etapa 6 — homologação

Desafios agora vinculados à finalidade (cadastro, comparação ou assinatura), além do usuário e entrega. Desafios anteriores são rejeitados. A prova de vida continua dependente do cliente e não constitui proteção antifraude validada.

Workflow GitHub Actions executa instalação, testes, validação Prisma e build. O lockfile anterior não contém face-api; usa-se npm install até atualizar e versionar package-lock.json em ambiente conectado. Depois, trocar para npm ci.

## Antes de produção
- Em Codespaces: npm install; npm test; npx prisma validate; npm run build. Versionar package-lock.json atualizado.
- Em branch de teste do Neon, fazer backup, aplicar schema e prisma/sql/proteger-assinaturas.sql; verificar que UPDATE/DELETE de entregas assinadas e INSERT/UPDATE/DELETE dos itens são rejeitados. Não usar credenciais de proprietário para a aplicação em produção.
- Validar isolamento entre empresas, PDF e QR, PIN, concorrência e expiração de desafios.
- Testar câmera com pessoas reais, fotografias, vídeos e tentativas de adulteração do cliente. Não habilitar biometria em produção sem avaliação independente; EPI_FACE_PILOT=false por padrão.
- Validar base legal, retenção, transparência e direitos dos titulares com responsável pela LGPD.

Nenhuma alteração foi aplicada ao Neon ou à Vercel nesta etapa.
