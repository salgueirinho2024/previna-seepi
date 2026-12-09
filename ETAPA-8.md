> **Histórico do piloto.** As instruções atuais estão em [IMPLANTACAO-FACEIO.md](IMPLANTACAO-FACEIO.md).

# Etapa 8 — tratamento de biometria corrompida
- Validação do formato do envelope AES-GCM e limite de tamanho antes da descriptografia.
- Falhas de autenticação, chave, contexto ou JSON retornam erro controlado, sem aceitar o rosto.
- Teste unitário de adulteração, chave incorreta e troca de contexto.
- Não houve alteração no banco Neon, nem build completo ou teste físico. Manter EPI_FACE_PILOT=false em produção. A prova de vida continua experimental e não constitui validação antifraude.
