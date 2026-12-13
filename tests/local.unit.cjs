const test = require("node:test"),
  assert = require("node:assert/strict");
const { encrypt, decrypt } = require("../lib/local-template.ts");
const { receipt, reviewSeal } = require("../lib/receipt.ts");
const { localAcceptance } = require("../lib/acceptance.ts");
test("referência criptografada fica restrita à pessoa e à empresa", () => {
  const key = Buffer.alloc(32, 8),
    data = encrypt([0.1, 0.3], key, "one");
  assert.deepEqual(decrypt(data, key, "one"), [0.1, 0.3]);
  assert.throws(() => decrypt(data, key, "two"));
  assert.throws(() => decrypt(data, Buffer.alloc(32), "one"));
});
test("cadastro e entrega com câmera, sessão e banco simulados", async () => {
  const empresaId = "test",
    key = "s".repeat(40),
    url = "https://example.org";
  Object.assign(process.env, {
    NEXTAUTH_URL: url,
    EPI_PAD_V1SE_ENABLED: "true",
    EPI_LOCAL_EMPRESA_ID: empresaId,
    EPI_SIGNATURE_SECRET: key,
    EPI_LOCAL_STORAGE_KEY: "a".repeat(64),
    DIDIT_EMPRESA_ID: empresaId,
  });
  assert.equal(require("../lib/didit.ts").automatic(empresaId), false);
  const c = {
    id: "c",
    nome: "Teste",
    faceTemplate: null,
    faceChallenge: null,
    localFailures: 0,
  };
  const e = {
    id: "e",
    empresaId,
    empresa: { nome: "Empresa", cnpj: "11222333000181" },
    entregueEm: new Date(),
    itens: [
      { id: "1", quantidade: 1, item: { nome: "EPI", ca: "123", empresaId } },
    ],
  };
  let role = "admin",
    mode = "ok",
    steps;
  const db = {
    user: { findFirst: () => ({ role }) },
    attemptBucket: { createMany: () => ({ count: 5 }) },
    epiPdfOriginal: { create: () => {} },
    epiAudit: { create: () => {} },
    $transaction: (fn) => fn(db),
    $queryRaw: () => [],
    colaborador: {
      findMany: () => [],
      findFirstOrThrow: () => c,
      findFirst: () => c,
      update: ({ data }) => Object.assign(c, data),
      updateMany: ({ data }) => {
        Object.assign(c, data);
        return { count: 1 };
      },
    },
    entrega: {
      findFirst: () => (e.assinado ? null : e),
      update: ({ data }) => Object.assign(e, data),
    },
  };
  function analyze(s) {
    const pose = steps[0];
    const points = Array.from({ length: 68 }, () => ({ x: 50, y: 0 }));
    points[36].x = 0;
    points[45].x = 100;
    if (mode !== "still") {
      points[30].x = pose === "left" ? 80 : pose === "right" ? 20 : 50;
      points[66].y = pose === "open" ? 20 : 0;
    }
    return mode === "empty"
      ? null
      : {
          light: 100,
          pixelId: String(s),
          points,
          vector: Array(128).fill(mode === "other" ? 1 : 0),
        };
  }
  for (const [path, exports] of [
    [
      "next-auth",
      { getServerSession: () => ({ user: { id: "u", empresaId } }) },
    ],
    ["../lib/auth.ts", {}],
    ["../lib/security.ts", { audit: async () => {}, limit: async () => true }],
    [
      "../lib/local-pad.cjs",
      {
        dualEnabled: () => true,
        enabled: () => true,
        prepare: async () => {},
        assess: async () => ({
          passed: true,
          score: 1,
          v1se: { score: 0.98, passed: true },
        }),
      },
    ],
    ["../lib/prisma.ts", { prisma: db }],
    ["../lib/local-inference.cjs", { analyze }],
  ])
    require.cache[require.resolve(path)] = { loaded: true, exports };
  const fn = require("../app/api/local-face/route.ts").POST;
  const post = (data) =>
    fn(
      new Request(url, {
        method: "POST",
        headers: { origin: url, "content-type": "application/json" },
        body: JSON.stringify(data),
      }),
    );
  const base = {
    colaboradorId: "c",
    accept: true,
    privacy: "BIO-10",
    version: localAcceptance.version,
  };
  async function begin(extra = {}) {
    c.faceChallenge = null;
    const r = await post({ ...base, ...extra, action: "start" });
    assert.equal(r.status, 200);
    const a = await r.json();
    steps = a.steps;
    c.faceChallenge = JSON.stringify({
      ...JSON.parse(c.faceChallenge),
      start: Date.now() - 9000,
    });
    return {
      ...base,
      ...extra,
      action: "finish",
      nonce: a.nonce,
      frames: ["AA==", "AQ==", "Ag==", "Aw==", "BA=="],
    };
  }
  db.colaborador.findMany = () => [
    {
      id: "second",
      faceTemplate: encrypt(
        Array(128).fill(0),
        Buffer.from("a".repeat(64), "hex"),
        JSON.stringify({ empresaId, colaboradorId: "second" }),
      ),
    },
  ];
  const dup = await post(await begin());
  assert.equal(dup.status, 409);
  assert.match((await dup.json()).error, /vinculado/);
  assert.equal(c.faceTemplate, null);
  db.colaborador.findMany = () => [];
  assert.equal((await post(await begin())).status, 200);
  assert.match(c.faceTemplate, /^local7:/);
  role = "user";
  assert.equal(
    (await post({ action: "revoke", colaboradorId: "c" })).status,
    403,
  );
  const extra = {
    entregaId: e.id,
    review: reviewSeal(receipt(e, c, localAcceptance), "u", key),
  };
  for (mode of ["empty", "other"]) {
    const refusal = await post(await begin(extra));
    assert.equal(refusal.status, 409);
    assert.match(
      (await refusal.json()).error,
      { empty: /único rosto/, still: /Movimento/, other: /com o cadastro/ }[
        mode
      ],
    );
    assert.ok(!e.assinado);
  }
  const repeated = await begin(extra);
  repeated.frames.fill("0");
  assert.match((await (await post(repeated)).json()).error, /repetiu/);
  mode = "ok";
  const changed = await begin(extra);
  e.itens[0].quantidade = 2;
  assert.equal((await post(changed)).status, 409);
  e.itens[0].quantidade = 1;
  const stale = await begin(extra);
  c.faceChallenge = JSON.stringify({
    ...JSON.parse(c.faceChallenge),
    start: Date.now() - 125000,
  });
  assert.equal((await post(stale)).status, 409);
  const valid = await begin(extra);
  assert.equal((await post({ ...valid, entregaId: "b" })).status, 409);
  assert.equal((await post(valid)).status, 200);
  assert.equal((await post(valid)).status, 409);
  assert.equal(JSON.parse(e.signaturePayload).faceAuth.certified, false);
  assert.ok(e.assinado && e.signatureSeal);
  const evidence = JSON.parse(e.signaturePayload);
  assert.equal(evidence.faceAuth.maxDistance, 0);
  assert.equal(evidence.faceAuth.pad.frames.length, 5);
  assert.equal(evidence.audit.privacyVersion, "BIO-10");
  const report = require("../lib/evidence-pdf.cjs")
    .pdf(e.signaturePayload, e.signatureDigest, url, {}, { events: [] })
    .toString("latin1");
  assert.ok(report.includes("0.98000") && report.includes("1.00000"));
  e.assinado = false;
  mode = "other";
  for (let i = 0; i < 5; i++)
    assert.equal((await post(await begin(extra))).status, 409);
  assert.ok(c.localLockedUntil > Date.now());
  assert.equal(
    (await post({ ...base, ...extra, action: "start" })).status,
    429,
  );
});
