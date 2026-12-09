> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Etapa 5 — testes e consistência
- Assinatura usa transação e bloqueio da entrega antes da leitura dos itens; depende da aplicação do SQL da etapa 4 para serializar alterações concorrentes. Ainda não testado em PostgreSQL.
- Validação de vetor e desafio extraída para módulo testável; rejeita vetores nulos, inválidos e desafio expirado ou vinculado a outra entrega/usuário.
- `npm test`: seis testes unitários aprovados no Node 22.
- O desafio ainda é declarado pelo cliente; não comprova prova de vida. Não houve testes com fotos, vídeos ou câmera real. Manter EPI_FACE_PILOT desativado em produção.
- npm ci --offline falhou por ausência de @vladmandic/face-api no cache. O lockfile anterior não contém essa dependência. Em Codespaces executar `npm install`, `npm test`, `npm run build`, e versionar o lockfile atualizado. Não foi possível compilar aqui.
- Aplicar SQL em banco de homologação e testar concorrência, permissões e exclusão. LGPD exige validação da empresa controladora.
