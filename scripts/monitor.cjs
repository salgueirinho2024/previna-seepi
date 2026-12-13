const sharp = require("sharp");
async function check() {
  const frame = await sharp({
    create: { width: 320, height: 320, channels: 3, background: "#888888" },
  })
    .jpeg()
    .toBuffer();
  const jpeg = frame.toString("base64");
  const pad = require("../lib/local-pad.cjs");
  const result = await pad.assess(jpeg, {
    x: 90,
    y: 90,
    width: 140,
    height: 140,
  });
  if (
    !result.v1se ||
    !Number.isFinite(result.score) ||
    !Number.isFinite(result.v1se.score) ||
    (await require("../lib/local-inference.cjs").analyze(jpeg))
  )
    throw Error("Autoteste falhou");
  console.log("CPU, WASM, V2 e V1SE operacionais no executor.");
}
check().catch(() => {
  console.error("Falha do motor no executor");
  process.exitCode = 1;
});
