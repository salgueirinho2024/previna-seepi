const test = require("node:test");
const assert = require("node:assert/strict");
const { encode } = require("next-auth/jwt");
const { PrismaClient } = require("@prisma/client");
const { receipt, reviewSeal, sealSignature } = require("../lib/receipt.ts");

const base = process.env.NEXTAUTH_URL;
const databaseUrl = new URL(process.env.DATABASE_URL);
if (process.env.EPI_INTEGRATION_TEST !== "true" || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) ||
    databaseUrl.hostname !== "127.0.0.1") {
  throw new Error("Use somente um servidor e um PostgreSQL local descartável.");
}

const db = new PrismaClient();
const pin = "94016283";

async function tenant(name, id) {
  const company = await db.empresa.create({ data: { nome: name, id } });
  const user = await db.user.create({ data: {
    empresaId: company.id, name, email: company.id + "@example.invalid", passwordHash: "synthetic",
  } });
  const token = await encode({ secret: process.env.NEXTAUTH_SECRET, token: {
    sub: user.id, empresaId: company.id, empresaNome: name, role: "admin",
  } });
  const employee = await db.colaborador.create({ data: { empresaId: company.id, nome: "PESSOA TESTE RESTRITA" } });
  return { company, user, employee, cookie: "next-auth.session-token=" + token };
}

async function delivery({ company, employee }) {
  const item = await db.itemEPI.create({ data: { empresaId: company.id, nome: "Luva de teste", ca: "12345" } });
  const order = await db.solicitacao.create({ data: { empresaId: company.id, colaboradorId: employee.id, motivo: "Teste" } });
  return db.entrega.create({
    data: {
      empresaId: company.id, colaboradorId: employee.id, solicitacaoId: order.id,
      itens: { create: { itemId: item.id, quantidade: 2 } },
    },
    include: { empresa: true, itens: { include: { item: true } } },
  });
}

function post(path, json, options = {}) {
  return fetch(base + path, {
    method: "POST", headers: { origin: base, "content-type": "application/json", ...options },
    body: JSON.stringify(json),
  });
}

function credential(actor, action, args = {}, target = actor.employee) {
  return post("/api/faceid", { action, colaboradorId: target.id, pin, termVersion:require("../lib/acceptance.ts").acceptance.version, ...args }, { cookie: actor.cookie });
}

function biometrics(actor, action, args = {}, target = actor.employee) {
  return post("/api/faceio/cadastro", { action, colaboradorId: target.id, ...args }, { cookie: actor.cookie });
}

function webhook(eventName, facialId, token = "test-hook-secret", appId = "fio-test") {
  return post("/api/faceio/webhook", { appId, eventName, facialId }, { "www-authenticate": "Bearer " + token });
}

test("integração HTTP, banco PostgreSQL e migração com FACEIO simulado", async (t) => {
  try {
    const a = await tenant("Empresa A sintética", "empresa-teste-faceio");
    const b = await tenant("Empresa B sintética");
    const deliveryA = await delivery(a);
    const deliveryB = await delivery(b);

    await t.test("PIN e cadastro respeitam o escopo da empresa", async () => {
      assert.equal((await credential(a, "enroll")).status, 403);
      assert.equal((await credential(b, "enroll")).status, 200);
      assert.equal((await credential(b, "enroll", {}, a.employee)).status, 404);
      assert.equal((await biometrics(b, "begin", { acknowledged: true }, a.employee)).status, 404);
      assert.equal((await biometrics(b, "begin", { acknowledged: true })).status, 503);
    });

    await t.test("webhook rejeita token ou aplicação divergente; AUTH e rota antiga não assinam", async () => {
      assert.equal((await webhook("AUTH", "fake-auth", "errado")).status, 401);
      assert.equal((await webhook("AUTH", "fake-auth", "test-hook-secret", "fio-other")).status, 400);
      assert.equal((await webhook("AUTH", "fake-auth")).status, 200);
      assert.equal((await webhook("AUTH", "fake-auth")).status, 200);
      assert.equal(await db.faceioEnrollmentReceipt.count(), 0);
      assert.equal((await credential(a, "signFace", { entregaId: deliveryA.id, accept: true })).status, 400);
      assert.equal((await db.entrega.findUniqueOrThrow({ where: { id: deliveryA.id } })).assinado, false);
    });

    await t.test("cadastro supervisionado, repetição, exclusão e recadastro", async () => {
      assert.equal((await webhook("ENROLL", "demo-old-receipt")).status, 200);
      await new Promise((resolve) => setTimeout(resolve, 30));
      const begin = await biometrics(a, "begin", { acknowledged: true });
      assert.equal(begin.status, 200);
      const { token } = await begin.json();
      assert.equal((await webhook("ENROLL", "demo-old-receipt")).status, 200);
      assert.equal((await biometrics(a, "finish", { token, facialId: "demo-old-receipt" })).status, 425);
      assert.equal((await biometrics(a, "finish", { token, facialId: "demo-enroll-1" })).status, 425);
      assert.equal((await webhook("ENROLL", "demo-enroll-1")).status, 200);
      assert.equal((await webhook("ENROLL", "demo-enroll-1")).status, 200);
      const finish = { token, facialId: "demo-enroll-1" };
      const results = await Promise.all([biometrics(a, "finish", finish), biometrics(a, "finish", finish)]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const linked = await db.colaborador.findUniqueOrThrow({ where: { id: a.employee.id } });
      assert(linked.faceioEncryptedId && !linked.faceioEncryptedId.includes("demo-enroll-1"));
      assert.equal(await db.faceioEnrollmentReceipt.count(), 2);
      assert.equal((await biometrics(b, "delete", {}, a.employee)).status, 404);
      const diagnosis = await biometrics(a, "diagnose", { facialId: "demo-enroll-1", entregaId: deliveryA.id });
      assert.equal(diagnosis.status, 200);
      assert.deepEqual(await diagnosis.json(), { ok: true, signed: false });
      assert.equal((await db.entrega.findUniqueOrThrow({ where: { id: deliveryA.id } })).assinado, false);
      assert.equal((await biometrics(a, "delete")).status, 200);
      const next = await biometrics(a, "begin", { acknowledged: true });
      assert.equal(next.status, 200);
      const renew = await next.json();
      assert.equal((await webhook("ENROLL", "demo-enroll-1")).status, 200);
      assert.equal((await biometrics(a, "finish", { ...renew, facialId: "demo-enroll-1" })).status, 425);
      assert.equal((await webhook("ENROLL", "a0123456789bcdefa0123456789bcdef")).status, 200);
      const employee = await db.colaborador.findUniqueOrThrow({ where: { id: a.employee.id } });
      const original = JSON.parse(employee.faceioEnrollment);
      const started = Date.now() - 360_000;
      await db.colaborador.update({ where: { id: employee.id },
        data: { faceioEnrollment: JSON.stringify({ token: original.token, operator: original.operator, started }) } });
      await db.faceioEnrollmentReceipt.updateMany({
        where: { consumedAt: null, receivedAt: { gte: new Date(original.started) } },
        data: { receivedAt: new Date(started + 30_000) },
      });
      assert.equal((await biometrics(a, "finish", { ...renew, facialId: "a0123456789bcdefa0123456789bcdef" })).status, 409);
      const recovery = await biometrics(a, "begin", { acknowledged: true, resume: true });
      assert.equal(recovery.status, 200);
      const recovered = await recovery.json();
      assert.equal((await biometrics(a, "finish", { ...recovered, facialId: "demo-enroll-1" })).status, 425);
      assert.equal((await biometrics(a, "finish", { ...recovered, facialId: "A0123456789BCDEFA0123456789BCDEF-fio-test" })).status, 200);
    });

    await t.test("só a ficha conferida pode ser assinada; concorrência gera uma evidência", async () => {
      const key = process.env.EPI_SIGNATURE_SECRET;
      let review = reviewSeal(receipt(deliveryA, a.employee), a.user.id, key);
      const ficha = await fetch(base + "/ficha-epi/" + a.employee.id + "/" + deliveryA.id, { headers: { cookie: a.cookie } });
      assert.equal(ficha.status, 200);
      const fichaHtml = await ficha.text();
      assert.doesNotMatch(fichaHtml, /Assinar por PIN/);
      assert.match(fichaHtml, /Aceitar e assinar com o rosto/);
      assert(fichaHtml.includes(review));
      const sign = (actor, extra = {}) => credential(actor, "startFace", { entregaId: deliveryA.id, accept: true, review, ...extra });
      assert.equal((await credential(a, "startFace", { entregaId: deliveryB.id, accept: true, review })).status, 409);
      assert.equal((await sign(a, { accept: false })).status, 400);
      const line = deliveryA.itens[0];
      await db.entregaItem.update({ where: { id: line.id }, data: { quantidade: 3 } });
      assert.equal((await sign(a)).status, 409);
      line.quantidade = 3;
      review = reviewSeal(receipt(deliveryA, a.employee), a.user.id, key);
      const {token}=await (await sign(a)).json();
      const facialId="a0123456789bcdefa0123456789bcdef";
      assert.equal((await webhook("AUTH",facialId)).status,200);
      const fields={entregaId:deliveryA.id,accept:true,review,token,facialId};
      const {prompt}=await (await credential(a,"finishFace",fields)).json();
      const finish=()=>credential(a,"finishFace",{...fields,prompt,witness:true});
      const results = await Promise.all([finish(), finish()]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
      const saved = await db.entrega.findUniqueOrThrow({ where: { id: deliveryA.id } });
      assert.equal(saved.assinaturaTipo, "eletronica_facial");
      const payload = JSON.parse(saved.signaturePayload);
      assert.equal(payload.itens[0].quantidade, 3);
      assert.equal(payload.itens[0].ca, "12345");
      assert.equal(payload.operador, a.user.id);
      assert.equal(payload.assinadoEm, saved.assinadoEm.toISOString());
      await assert.rejects(db.entregaItem.update({ where: { id: line.id }, data: { quantidade: 4 } }));
      await assert.rejects(db.entrega.delete({ where: { id: deliveryA.id } }));

      const path = "/api/assinatura-pdf/" + deliveryA.id;
      assert.equal((await fetch(base + path, { headers: { cookie: b.cookie } })).status, 404);
      const pdf = await fetch(base + path + "?view=print", { headers: { cookie: a.cookie } });
      assert.equal(pdf.status, 200);
      assert.match(pdf.headers.get("content-disposition"), /^inline/);
      assert.match(await pdf.text(), /^%PDF/);
      const download = await fetch(base + path, { headers: { cookie: a.cookie } });
      assert.match(download.headers.get("content-disposition"), /^attachment/);
      const publicPage = await fetch(base + "/validar/" + saved.signatureDigest);
      assert.equal(publicPage.status, 200);
      const html = await publicPage.text();
      assert.match(html, /selo íntegro/);
      assert.doesNotMatch(html, /PESSOA TESTE RESTRITA|Luva de teste|Empresa A sintética/);
    });

    await t.test("registro histórico continua verificável e páginas legais são públicas", async () => {
      const key = process.env.EPI_SIGNATURE_SECRET;
      const historical = JSON.stringify({ ...receipt(deliveryB, b.employee), version: 1,
        assinadoEm: new Date().toISOString(), method: "FACE_PIN_PILOTO", faceEvidence: { distance: .2 } });
      const seal = sealSignature(historical, key);
      await db.entrega.update({ where: { id: deliveryB.id }, data: {
        ...seal, signaturePayload: historical, assinado: true, assinaturaTipo: "eletronica_face_piloto",
      } });
      const page = await fetch(base + "/validar/" + seal.signatureDigest);
      assert.match(await page.text(), /Registro histórico do piloto/);
      assert.equal((await fetch(base + "/privacidade")).status, 200);
      assert.equal((await fetch(base + "/termos")).status, 200);
    });
  } finally {
    await db.$disconnect();
  }
});
