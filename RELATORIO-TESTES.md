# Relatório de testes — Previna-se EPI

**Em 09/12/2026**  
Ambiente local com Node.js 24.22.3, Next.js 16.5.1, React 19, Prisma 5.22.0 e PostgreSQL 19 beta. Foi usado código de produção servido por `next start`. As chamadas REST do FACEIO foram simuladas e os eventos de webhook foram enviados localmente com dados sintéticos.

| Verificação | Resultado |
| --- | --- |
| `npm test` | 6 testes aprovados. SHA-256 e HMAC, PDF com QR vetorial, PIN scrypt existente, AES-GCM com contexto autenticado, autenticação e formato de webhook e selo de revisão associado a operador, ficha, CA e quantidade. |
| `npx prisma validate` | Esquema válido. |
| Migração | Esquema inicial do ZIP criado em PostgreSQL descartável. SQL incremental aplicado e reaplicado. Esquema resultante sincronizado com o Prisma. Triggers de proteção instalados. |
| `npm run test:integration` | 5 cenários HTTP aprovados em PostgreSQL local. O runner contabiliza 6 testes com a suíte agregadora. |
| `npm run typecheck` | Tipos de rotas gerados e `tsc --noEmit` aprovado. |
| `npm run build` | Build otimizado de produção aprovado. |
| PDF e QR | PDF de teste aberto pelo Poppler, renderizado a 230 dpi e QR decodificado com jsQR. O resultado coincidiu com o caminho público esperado e o SHA-256 do registro. |
| `npm audit --omit=dev` | Zero alertas de dependências de produção retornados pelo registro no momento da consulta. |

## Integração HTTP

1. Cadastro PIN, escopo entre empresas e limite do FACEIO à empresa autorizada.
2. Bearer incorreto e aplicação divergente rejeitados. Repetição de AUTH e tentativa pela rota experimental anterior sem assinatura.
3. Cadastro supervisionado aguarda webhook. Evento anterior à operação e repetido não liberam cadastro. Confirmações concorrentes consomem um único recibo. Exclusão remota simulada e recadastro com novo ID aprovados. O diagnóstico do widget mantém a ficha pendente.
4. Ficha exibida com o mesmo selo de revisão validado pelo backend. Aceite ausente, troca de ficha e mudança de quantidade rejeitados. Assinatura dupla gera uma única evidência. Edição de item e exclusão após assinatura bloqueadas. PDF oferecido como anexo e para impressão. Download bloqueado para outra empresa. Validação pública procura o selo sem expor os dados de teste.
5. Registro histórico do piloto ainda verificável. Páginas de Privacidade e Termos abertas sem autenticação.

## Em aberto

- Câmera física, captura real, erros específicos de cada dispositivo e condições de iluminação, configuração efetiva de anti-spoofing e duplicação no console e chamadas reais ao FACEIO ainda aguardam homologação.
- Webhook FACEIO → Vercel e comportamento na branch de homologação do Neon ainda aguardam implantação. O banco e o deploy de produção não foram alterados.
- Revisão dos avisos por controlador, base legal do art. 11, transferências internacionais, retenção e prova do procedimento presencial dependem da empresa. A documentação da API consultada não define evidência por autenticação que permita concluir assinatura facial vinculada à ficha.

## Reproduzir com banco local descartável

Instale dependências e use um banco PostgreSQL vazio, exclusivamente em loopback. Por exemplo, com Docker disponível:

```bash
docker run -d --rm --name epi-teste-db -e POSTGRES_PASSWORD=epi_teste \
  -p 127.0.0.1:55432:5432 postgres:17
docker exec epi-teste-db pg_isready -U postgres
export DATABASE_URL=postgresql://postgres:epi_teste@127.0.0.1:55432/postgres
npm ci
npm test
npx prisma validate
npm run typecheck
npm run build
bash tests/run-local.sh
docker stop epi-teste-db
```

Espere `accepting connections` no `pg_isready` antes de rodar o script. O script cria o esquema e as proteções, inicia o servidor local na porta 3345, configura um stub restrito à execução de teste e encerra o servidor ao final. Use um banco vazio para cada nova execução. O caminho de atualização a partir do esquema anterior foi validado separadamente, criando a base a partir do `prisma/schema.prisma` do arquivo recebido e aplicando o SQL incremental.
