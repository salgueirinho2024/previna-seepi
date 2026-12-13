const test = require("node:test");
const assert = require("node:assert/strict");
const { sealSignature } = require("../lib/receipt.ts");
const { hasCA } = require("../lib/acceptance.ts");
test("CA ausente ou sem número é rejeitado", () => {
  for (const n of [null, "—", "0", "CA", "N/A", "0000"])
    assert.equal(hasCA(n), false);
  for (const n of ["12345", "CA 12.345", " 123 "]) assert.equal(hasCA(n), true);
});
test("Exportação exige administrador da empresa e registro íntegro", async () => {
  const key = (process.env.EPI_SIGNATURE_SECRET = "s".repeat(40));
  process.env.NEXTAUTH_URL = "https://test.invalid";
  const signaturePayload = JSON.stringify({
    empresaId: "e",
    entregaId: "d",
    colaboradorId: "c",
  });
  const record = {
    signaturePayload,
    ...sealSignature(signaturePayload, key),
    colaboradorId: "c",
  };
  let admin = false;
  process.env.EPI_AUDIT_KEY = "d".repeat(64);
  const db = {
    $transaction: (f) => f(db),
    $executeRaw: () => {},
    epiAudit: { findFirst: () => null, create: () => ({}), findMany: () => [] },
    user: {
      findFirst: ({ where }) =>
        admin && where.empresaId === "e" && where.role === "admin"
          ? { id: "u" }
          : null,
    },
    entrega: {
      findFirst: ({ where }) =>
        where.empresaId === "e" && where.assinado ? record : null,
    },
  };
  for (const [path, exports] of [
    [
      "next-auth",
      { getServerSession: () => ({ user: { id: "u", empresaId: "e" } }) },
    ],
    ["../lib/auth.ts", {}],
    ["../lib/prisma.ts", { prisma: db }],
  ])
    require.cache[require.resolve(path)] = { loaded: true, exports };
  const { GET } = require("../app/api/assinatura-pdf/[entregaId]/route.ts");
  const run = () =>
    GET(new Request("https://test.invalid/api/assinatura-pdf/d?view=audit"), {
      params: Promise.resolve({ entregaId: "d" }),
    });
  assert.equal((await run()).status, 403);
  admin = true;
  const body = await (await run()).json();
  assert.equal(body.payloadOriginalUTF8, signaturePayload);
  assert.equal(body.sha256, record.signatureDigest);
  const { pdfHash } = require("../lib/pdf-crypto.ts");
  const dados = Buffer.from("original de teste");
  record.pdfOriginal = {
    empresaId: "e",
    entregaId: "d",
    digest: record.signatureDigest,
    dados,
    pdfSha256: pdfHash(dados),
  };
  const download = () =>
    GET(new Request("https://test.invalid/api/assinatura-pdf/d"), {
      params: Promise.resolve({ entregaId: "d" }),
    });
  assert.deepEqual(Buffer.from(await (await download()).arrayBuffer()), dados);
  record.pdfOriginal.dados = Buffer.from("outro");
  assert.equal((await download()).status, 409);
  record.signaturePayload += " ";
  assert.equal((await run()).status, 404);
});
