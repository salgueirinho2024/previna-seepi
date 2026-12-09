> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Etapa 7 — robustez das credenciais
- Validação de PIN centralizada, rejeitando hashes corrompidos sem erro de tamanho em timingSafeEqual.
- Rejeição de vetores esparsos, vetores armazenados inválidos e distâncias não finitas.
- Desafios expiram no instante limite e rejeitam corpo ausente.
- npm test: 9/9 aprovados. Instalação offline falhou ENOTCACHED para @vladmandic/face-api. Build não executado.
- Nenhuma mudança no Neon ou Vercel. Seguir ETAPA-6.md para homologação. Prova de vida continua não confiável contra adulteração do cliente; manter EPI_FACE_PILOT desativado em produção. Validação LGPD e testes físicos continuam pendentes.
