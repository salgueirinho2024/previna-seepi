const QRCode = require("./vendor/QRCode");
const { createHash, createHmac, timingSafeEqual } = require("node:crypto");
function verify(payload, digest, seal, key) {
  return (
    typeof payload === "string" &&
    typeof digest === "string" &&
    typeof seal === "string" &&
    typeof key === "string" &&
    key.length >= 32 &&
    /^[a-f0-9]{64}$/.test(seal) &&
    createHash("sha256").update(payload).digest("hex") === digest &&
    timingSafeEqual(
      Buffer.from(seal, "hex"),
      createHmac("sha256", key).update(payload).digest(),
    )
  );
}
const { jsPDF } = require("jspdf");
function pdf(payload, digest, url, profile = {}, report) {
  const p = JSON.parse(payload);
  if (p.operatorName)
    profile = {
      cpf: p.cpf,
      cargo: p.cargo,
      setor: p.setor,
      unidade: p.unidade,
    };
  const doc = new jsPDF({
    unit: "pt",
    format: "a4",
    putOnlyUsedFonts: true,
    floatPrecision: 4,
  });
  const ink = "#102639",
    gray = "#617380",
    green = "#00794b",
    edge = "#d6e1df";
  const clean = (v) => String(v || "—").replace(/[\x00-\x1f]/g, " ");
  const font = (size, bold) =>
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const wrap = (v, width, size = 9, bold = false) =>
    font(size, bold).splitTextToSize(clean(v), width);
  function text(v, x, y, size = 9, bold = false, color = ink, align = "left") {
    font(size, bold)
      .setTextColor(color)
      .text(v, x, y, { align, lineHeightFactor: 1.3 });
  }
  function rule(y, color = edge, x = 32, end = 563) {
    doc.setDrawColor(color).setLineWidth(0.65).line(x, y, end, y);
  }
  const date = (v, time = false) =>
    v
      ? new Date(v).toLocaleString("pt-BR", {
          timeZone: "America/Sao_Paulo",
          dateStyle: "short",
          ...(time ? { timeStyle: "medium" } : {}),
        })
      : "—";
  const method =
    p.method === "LOCAL"
      ? "facial experimental"
      : p.method === "DIDIT"
        ? "facial (Didit)"
        : p.method === "FACEIO"
          ? "facial"
          : p.method === "FACEIO_PIN"
            ? "facial + PIN"
            : p.method === "PIN_INDIVIDUAL"
              ? "PIN individual"
              : "registro histórico";
  const company = wrap(p.empresa, 195, 9, true);
  let y;
  function header() {
    text("FICHA DE CONTROLE DE ENTREGA DE EPI", 32, 47, 13, true);
    text(
      "Nos termos da NR-6 — Equipamento de Proteção Individual",
      32,
      64,
      8.6,
    );
    text(company, 563, 46, 9, true, ink, "right");
    if (p.cnpj)
      text(
        "CNPJ " + p.cnpj,
        563,
        48 + company.length * 12,
        8,
        false,
        gray,
        "right",
      );
    y = Math.max(83, 62 + company.length * 12 + (p.cnpj ? 12 : 0));
    rule(y);
    y += 16;
  }
  header();
  const fields = [
    ["Colaborador", p.nome],
    ["Matrícula", p.matricula],
    ["CPF *", profile.cpf],
    ["Cargo *", profile.cargo],
    ["Setor *", profile.setor],
    ["Unidade *", profile.unidade],
  ];
  for (const row of [fields.slice(0, 4), fields.slice(4)]) {
    const values = row.map((f) => wrap(f[1], 121, 9.2));
    const h = 29 + Math.max(...values.map((a) => a.length)) * 12;
    doc.setFillColor("#f3f6f5").rect(32, y, 531, h, "F");
    row.forEach(([label], i) => {
      text(label.toUpperCase(), 43 + i * 129, y + 15, 8, false, gray);
      text(values[i], 43 + i * 129, y + 29, 9.2);
    });
    y += h;
  }
  text(
    "* Dados cadastrais na emissão do PDF, fora do aceite do trabalhador.",
    32,
    y + 13,
    7.5,
    false,
    gray,
  );
  y += 37;
  const xs = [32, 100, 215, 252, 282, 338, 413, 569];
  function table() {
    [
      "DATA",
      "EPI",
      "CA",
      "QTD.",
      "MOTIVO",
      "PRÓX. TROCA",
      "ASSINATURA",
    ].forEach((v, i) => text(v, xs[i], y, 8, true, gray));
    rule(y + 7, ink);
    y += 23;
  }
  table();
  for (const item of p.itens) {
    const cells = [
      date(p.entregueEm),
      item.nome,
      item.ca,
      String(item.quantidade),
      "Entrega",
      date(item.proximaTroca),
      "Assinado (" + method + ") em " + date(p.assinadoEm),
    ];
    const cols = cells.map((v, i) =>
      wrap(v, xs[i + 1] - xs[i] - 6, 8.3, i === 1),
    );
    const count = Math.max(...cols.map((a) => a.length));
    if (y + Math.min(count, 38) * 11 > 778) {
      doc.addPage();
      header();
      y += 8;
      table();
    }
    for (let i = 0; i < count; i++) {
      if (y > 776) {
        doc.addPage();
        header();
        y += 8;
        table();
      }
      cols.forEach((c, j) => {
        if (c[i]) text(c[i], xs[j], y, 8.3, j === 1, j === 6 ? green : ink);
      });
      y += 11;
    }
    rule(y - 3);
    y += 14;
  }
  if (y + 465 > 790) {
    doc.addPage();
    header();
    text(clean(p.nome) + "  /  " + clean(p.matricula), 32, y + 8, 9, true);
    y += 33;
  }
  y += 10;
  text("Evidência eletrônica (registro original)", 32, y, 9.5, true);
  text("SHA-256: " + digest, 32, y + 15, 8.3);
  const qr = new QRCode(-1, 1);
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount(),
    scale = 102 / (n + 8);
  doc.setFillColor("#000000");
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c))
        doc.rect(
          32 + (c + 4) * scale,
          y + 27 + (r + 4) * scale,
          scale + 0.04,
          scale + 0.04,
          "F",
        );
  text("Assinatura eletrônica por " + method, 150, y + 55, 10, true, green);
  text("Assinado em " + date(p.assinadoEm, true) + " (Brasília)", 150, y + 73);
  text("Entrega: " + clean(p.entregaId), 150, y + 90, 8.5);
  text(
    "Leia o QR Code para consultar a integridade do registro.",
    150,
    y + 109,
    8.5,
    false,
    gray,
  );
  y += 145;
  for (const line of wrap(url, 528, 8)) {
    text(line, 32, y, 8, false, "#154460");
    const w = doc.getTextWidth(line);
    rule(y + 2, "#154460", 32, 32 + w);
    doc.link(32, y - 9, w, 12, { url });
    y += 11;
  }
  y += 21;
  text("Declaração de recebimento assinada", 32, y, 9, true);
  y += 15;
  if (p.acceptance) {
    text(
      "Adesão eletrônica por entrega · " + p.acceptance.version,
      32,
      y,
      8,
      false,
      gray,
    );
    y += 14;
  }
  if (p.method === "LOCAL") {
    text(
      "Comparação facial experimental sem certificação.",
      32,
      y,
      8,
      false,
      gray,
    );
    y += 14;
  }
  if (p.method === "DIDIT") {
    text(
      "Didit: prova de vida passiva e comparação facial aprovadas. Sessão: " +
        p.faceAuth.sessionId,
      32,
      y,
      8,
      false,
      gray,
    );
    y += 14;
  }
  if (p.method === "FACEIO") {
    text(
      p.audit?.liveness === "issuer_attested"
        ? "Prova de vida: atestado externo verificado."
        : "Prova de vida: sem atestado individual verificado.",
      32,
      y,
      8,
      false,
      gray,
    );
    y += 14;
  }
  if (p.presencial) {
    text(
      "Presença conferida pelo operador em " +
        date(p.presencial.confirmadoEm, true) +
        " (Brasília). Desafio: " +
        p.presencial.desafio,
      32,
      y,
      8,
      false,
      gray,
    );
    y += 14;
  }
  const term = wrap(p.term, 528);
  text(term, 32, y);
  y += term.length * 12 + 19;
  if (p.faceEvidence) {
    text(
      "Registro experimental. Prova de vida não verificada pelo servidor.",
      32,
      y,
      8,
    );
    y += 18;
  }
  const note = wrap(
    "Orientação de uso e conservação (NR-6) — Utilize os EPIs para a finalidade prevista, mantenha-os em boas condições e comunique qualquer alteração que os torne impróprios para uso.",
    528,
    8.7,
  );
  text(note, 32, y, 8.7, false, gray);
  y += note.length * 12 + 54;
  rule(y, ink, 32, 284);
  rule(y, ink, 310, 563);
  const name = wrap(p.nome, 245, 9);
  text(name, 158, y + 15, 9, false, ink, "center");
  text(
    "Assinatura do colaborador",
    158,
    y + 17 + name.length * 12,
    8,
    false,
    gray,
    "center",
  );
  text("Responsável pela entrega", 436, y + 15, 9, false, ink, "center");
  text(company, 436, y + 29, 8, false, gray, "center");
  if (report) {
    const nextPage = () => {
      doc.addPage();
      text(
        "PREVINA-SE   /   EVIDÊNCIAS DA ASSINATURA",
        32,
        48,
        13,
        true,
        green,
      );
      rule(62);
      y = 85;
    };
    nextPage();
    const fields = [
      ["Sistema", p.system || "Registro histórico"],
      ["Empresa", p.empresa],
      ["CNPJ", p.cnpj],
      ["Unidade", p.unidade],
      ["Colaborador", p.nome],
      ["Entrega", p.entregaId],
      ["Assinatura", p.signatureId],
      ["Operador", [p.operatorName, p.operador].filter(Boolean).join(" / ")],
      ["Horário interno UTC", p.assinadoEm],
      ["Método", method],
      ["Termos", p.audit?.termVersion],
      ["Aceite", p.audit?.accepted ? p.term : null],
      ["Tentativa", p.faceAuth?.attempt || p.signatureId],
      ["Comparação", p.faceAuth?.match ? "Compatível" : null],
      ["Ciência biométrica", p.audit?.privacyVersion],
      [
        "Distância euclidiana máxima (menor é melhor)",
        p.faceAuth?.maxDistance != null
          ? p.faceAuth.maxDistance.toFixed(5) +
            " / limite < " +
            p.faceAuth.distanceThreshold
          : null,
      ],
      [
        "V2 por quadro",
        p.faceAuth?.pad?.scores?.map((v) => v.toFixed(5)).join("  "),
      ],
      [
        "V1SE por quadro",
        p.faceAuth?.pad?.frames?.[0]?.v1se
          ? p.faceAuth.pad.frames.map((f) => f.v1se.score.toFixed(5)).join("  ")
          : null,
      ],
      ["Limiar PAD por modelo ativo", p.faceAuth?.pad?.threshold],
      [
        "Observação",
        "Pontuações experimentais. Não representam probabilidade de autenticidade.",
      ],
      [
        "Antifraude",
        p.faceAuth?.pad?.model
          ? p.faceAuth.pad.model +
            (p.faceAuth.pad.frames?.[0]?.v1se ? " + V1SE" : "") +
            " aprovado, experimental"
          : null,
      ],
      ["Motor", p.audit?.channel],
      ["IP informado", p.ip],
      ["Dispositivo informado", p.device],
      ["SHA-256 do PDF original", report.sha],
      ["HMAC do registro", report.seal],
      ["Selo do PDF", report.cert],
      [
        "Limites",
        "Horário do servidor sem carimbo externo. Eventos posteriores não integram o PDF original. QR da ficha na primeira parte.",
      ],
      ...report.events.map((e) => [
        e.criadoEm.toISOString(),
        e.evento + " / " + (e.operador || "sistema"),
      ]),
    ];
    for (const [key, value] of fields) {
      if (y > 744) nextPage();
      text(key, 32, y, 8, true, green);
      y += 13;
      for (const line of wrap(
        String(value || "Não registrado ou não aplicável"),
        515,
        9,
      )) {
        if (y > 766) nextPage();
        text(line, 32, y);
        y += 12;
      }
      y += 9;
    }
  }
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    rule(796);
    text("Previna-Se", 32, 814, 9, true, green);
    text(
      "Ficha de entrega de EPI     /     " + i + " de " + total,
      563,
      814,
      8,
      false,
      gray,
      "right",
    );
  }
  return Buffer.from(doc.output("arraybuffer"));
}
module.exports = { pdf, verify };
