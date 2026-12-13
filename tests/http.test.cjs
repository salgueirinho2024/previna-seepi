const test = require("node:test");
const assert = require("node:assert/strict");
const { encode } = require("next-auth/jwt");
const { PrismaClient } = require("@prisma/client");
const { receipt, reviewSeal, sealSignature } = require("../lib/receipt.ts");

const base = process.env.NEXTAUTH_URL;
const databaseUrl = new URL(process.env.DATABASE_URL);
if (
  process.env.EPI_INTEGRATION_TEST !== "true" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) ||
  databaseUrl.hostname !== "127.0.0.1"
) {
  throw new Error("Use somente um servidor e um PostgreSQL local descartável.");
}

const db = new PrismaClient();
const pin = "94016283";

async function tenant(name, id) {
  const company = await db.empresa.create({
    data: { nome: name, id, cnpj: "11222333000181" },
  });
  const user = await db.user.create({
    data: {
      empresaId: company.id,
      name,
      email: company.id + "@example.invalid",
      passwordHash: "synthetic",
    },
  });
  const token = await encode({
    secret: process.env.NEXTAUTH_SECRET,
    token: {
      sub: user.id,
      empresaId: company.id,
      empresaNome: name,
      role: "admin",
    },
  });
  const employee = await db.colaborador.create({
    data: { empresaId: company.id, nome: "PESSOA TESTE RESTRITA" },
  });
  return {
    company,
    user,
    employee,
    cookie: "next-auth.session-token=" + token,
  };
}

async function delivery({ company, employee }) {
  const item = await db.itemEPI.create({
    data: { empresaId: company.id, nome: "Luva de teste", ca: "12345" },
  });
  const order = await db.solicitacao.create({
    data: {
      empresaId: company.id,
      colaboradorId: employee.id,
      motivo: "Teste",
    },
  });
  return db.entrega.create({
    data: {
      empresaId: company.id,
      colaboradorId: employee.id,
      solicitacaoId: order.id,
      itens: { create: { itemId: item.id, quantidade: 2 } },
    },
    include: { empresa: true, itens: { include: { item: true } } },
  });
}

function post(path, json, options = {}) {
  return fetch(base + path, {
    method: "POST",
    headers: { origin: base, "content-type": "application/json", ...options },
    body: JSON.stringify(json),
  });
}

function credential(actor, action, args = {}, target = actor.employee) {
  return post(
    "/api/faceid",
    {
      action,
      colaboradorId: target.id,
      pin,
      termVersion: require("../lib/acceptance.ts").acceptance.version,
      ...args,
    },
    { cookie: actor.cookie },
  );
}

test("PostgreSQL e HTTP • PIN local, concorrência, empresas, PDF e auditoria", async () => {
  try {
    const a = await tenant("A", "teste-local"),
      b = await tenant("B");
    const d = await delivery(a);
    const args = {
      entregaId: d.id,
      accept: true,
      review: reviewSeal(
        receipt(d, a.employee),
        a.user.id,
        process.env.EPI_SIGNATURE_SECRET,
      ),
    };
    assert.equal((await credential(b, "enroll", {}, a.employee)).status, 404);
    assert.equal((await credential(a, "enroll")).status, 200);
    assert.equal(
      (await credential(a, "sign", { ...args, review: "0".repeat(64) })).status,
      409,
    );
    const res = await Promise.all([
      credential(a, "sign", args),
      credential(a, "sign", args),
    ]);
    assert.deepEqual(res.map((x) => x.status).sort(), [200, 409]);
    const get = (actor, path) =>
      fetch(base + path, { headers: { cookie: actor.cookie } });
    const path = "/api/assinatura-pdf/" + d.id;
    assert.equal((await get(b, path)).status, 404);
    const archive = await db.epiPdfOriginal.findUniqueOrThrow({
      where: { entregaId: d.id },
    });
    for (let i = 0; i < 2; i++)
      assert.deepEqual(
        Buffer.from(await (await get(a, path)).arrayBuffer()),
        archive.dados,
      );
    const report = await get(a, path + "?view=report");
    assert.equal(report.headers.get("content-type"), "application/pdf");
    assert.ok((await report.arrayBuffer()).byteLength > 1000);
    const validation = await (
      await fetch(base + "/validar/" + archive.digest)
    ).text();
    assert.ok(
      validation.includes(archive.pdfSha256) &&
        !validation.includes(a.employee.nome),
    );
    await assert.rejects(
      db.entrega.update({ where: { id: d.id }, data: { assinado: false } }),
    );
    await assert.rejects(
      db.epiPdfOriginal.update({
        where: { entregaId: d.id },
        data: { dados: Buffer.from("x") },
      }),
    );
    const logs = await db.epiAudit.findMany({
      where: { empresaId: a.company.id },
      orderBy: { id: "asc" },
    });
    assert.ok(logs.length >= 5);
    let head = "v1";
    for (const row of logs) {
      assert.equal(row.previous, head);
      assert.equal(row.mac, require("../lib/security.ts").auditMac(row));
      head = row.mac;
    }
    await assert.rejects(db.epiAudit.delete({ where: { id: logs[0].id } }));
    const access = (action, extra = {}) =>
      post(
        "/api/comprovante",
        { action, digest: archive.digest, ...extra },
        action === "download" ? {} : { cookie: a.cookie },
      );
    const { pin: code } = await (await access("issue")).json();
    assert.match(code, /^\d{10}$/);
    assert.deepEqual(
      Buffer.from(await (await access("download", { code })).arrayBuffer()),
      archive.dados,
    );
    assert.equal((await access("download", { code })).status, 403);
    assert.equal(
      (await access("cancel", { reason: "Retificação de teste" })).status,
      200,
    );
    assert.equal((await access("issue")).status, 403);
    assert.match(
      await (await fetch(base + "/validar/" + archive.digest)).text(),
      /Documento cancelado/,
    );
    assert.ok(
      (await db.epiAudit.count({ where: { evento: "CONSULTA_PUBLICA" } })) > 0,
    );
    const facial = {
      colaboradorId: a.employee.id,
      accept: true,
      version: require("../lib/acceptance.ts").localAcceptance.version,
    };
    const callFace = (payload) =>
      post("/api/local-face", { ...facial, ...payload }, { cookie: a.cookie });
    const start = await callFace({ action: "start" });
    assert.equal(start.status, 200);
    const { nonce } = await start.json();
    const frames = await Promise.all(
      [50, 80, 110, 140, 170].map(async (v) =>
        (
          await require("sharp")({
            create: {
              width: 320,
              height: 320,
              channels: 3,
              background: { r: v, g: v, b: v },
            },
          })
            .jpeg()
            .toBuffer()
        ).toString("base64"),
      ),
    );
    await new Promise((r) => setTimeout(r, 1600));
    const finish = { action: "finish", nonce, frames };
    const refused = await callFace(finish);
    assert.equal(refused.status, 409);
    assert.match((await refused.json()).error, /único rosto/);
    assert.equal((await callFace(finish)).status, 409);
    for (const page of [
      "/dashboard",
      "/inventario",
      "/colaboradores",
      "/colaboradores/" + a.employee.id + "/editar",
      "/setores",
      "/solicitacoes",
      "/solicitacoes/nova",
      "/devolucoes",
      "/relatorios",
      "/configuracoes",
      "/treinamentos",
      "/treinamentos/registrar",
      "/auditoria",
      "/laboratorio-biometrico",
      "/ficha-epi/" + a.employee.id + "/" + d.id,
    ]) {
      const response = await get(a, page);
      assert.equal(response.status, 200, page);
      const html = await response.text();
      assert.ok(
        !html.includes("NEXT_REDIRECT") &&
          !html.includes("signaturePin") &&
          !html.includes("faceTemplate"),
        page,
      );
    }
    const lab = await db.labTrial.create({
      data: {
        empresaId: a.company.id,
        operador: a.user.id,
        kind: "real",
        device: "Teste",
        result: { quality: false },
      },
    });
    const sendLab = (action) =>
      post(
        "/api/biometric-lab",
        { action, id: lab.id, reason: "rótulo incorreto" },
        { cookie: a.cookie },
      );
    assert.equal((await sendLab("invalidate")).status, 200);
    assert.equal((await (await sendLab("list")).json()).rows[0].invalid, true);
    await db.user.update({ where: { id: a.user.id }, data: { role: "user" } });
    assert.equal((await get(a, path + "?view=report")).status, 403);
    assert.equal(
      (
        await post(
          "/api/biometric-lab",
          { action: "list" },
          { cookie: a.cookie },
        )
      ).status,
      403,
    );
  } finally {
    await db.$disconnect();
  }
});
