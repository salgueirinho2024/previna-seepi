// Experimental presentation attack detection. Never a certification or proof of camera provenance.
const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const enabled = () => process.env.EPI_LOCAL_PAD_ENABLED === "true";
const dualEnabled = () => enabled() && (process.env.EPI_PAD_V1SE_ENABLED ?? "true") === "true";
const pinnedV1 = "6d8759f1a55b73eb73d1d487a1af51496da6e866ee31933c19ec6d495ff739fa";
let ready;
function crop(box, width, height, factor = 2.7) {
  if (
    ![box.x, box.y, box.width, box.height].every(Number.isFinite) ||
    box.width <= 0 ||
    box.height <= 0
  )
    throw Error("invalid face box");
  const scale = Math.min(
    factor,
    (width - 1) / box.width,
    (height - 1) / box.height,
  );
  const w = Math.max(1, Math.floor(box.width * scale)),
    h = Math.max(1, Math.floor(box.height * scale));
  return {
    left: Math.max(
      0,
      Math.min(width - w, Math.floor(box.x + box.width / 2 - w / 2)),
    ),
    top: Math.max(
      0,
      Math.min(height - h, Math.floor(box.y + box.height / 2 - h / 2)),
    ),
    width: w,
    height: h,
  };
}
function realScore(logits) {
  if (logits.length !== 3 || !Array.from(logits).every(Number.isFinite))
    throw Error("invalid PAD output");
  const max = Math.max(...logits),
    exp = Array.from(logits, (x) => Math.exp(x - max));
  return exp[1] / exp.reduce((a, b) => a + b, 0);
}
async function init(v1 = false) {
  const expected = v1
    ? (process.env.EPI_PAD_V1SE_SHA256 ?? pinnedV1)
    : process.env.EPI_LOCAL_PAD_SHA256;
  if (!/^[a-f0-9]{64}$/i.test(expected || ""))
    throw Error("PAD model hash missing");
  if (v1 && expected.toLowerCase() !== pinnedV1) throw Error("V1SE hash mismatch");
  const bytes = await fs.readFile(
    path.join(
      process.cwd(),
      "models",
      v1 ? "minifasnet-v1se.onnx" : "minifasnet-v2.onnx",
    ),
  );
  if (
    createHash("sha256").update(bytes).digest("hex") !== expected.toLowerCase()
  )
    throw Error("PAD model hash mismatch");
  const ort = require("onnxruntime-node");
  const session = await ort.InferenceSession.create(bytes, {
    executionProviders: ["cpu"],
    intraOpNumThreads: 1,
    interOpNumThreads: 1,
  });
  if (session.inputNames.length !== 1 || session.outputNames.length !== 1)
    throw Error("unexpected model interface");
  return { ort, session, modelHash: expected.toLowerCase() };
}
async function prepare() {
  return (ready ??= Promise.all([
    init(),
    (process.env.EPI_PAD_V1SE_ENABLED ?? "true") === "true" ? init(true) : null,
  ]).catch((e) => {
    ready = null;
    throw e;
  }));
}
function toModelInput(rgb) {
  if (rgb.length !== 80 * 80 * 3) throw Error("invalid crop");
  const n = 80 * 80,
    input = new Float32Array(n * 3);
  // Original MiniFASNet uses BGR float pixels in [0,255], not [0,1].
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) input[c * n + i] = rgb[i * 3 + 2 - c];
  return input;
}
async function single(jpeg, box, model, factor) {
  const { ort, session, modelHash } = model;
  const sharp = require("sharp");
  const rgb = await sharp(Buffer.from(jpeg, "base64"), {
    limitInputPixels: 102400,
  })
    .extract(crop(box, 320, 320, factor))
    .resize(80, 80, { fit: "fill" })
    .removeAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer();
  const input = toModelInput(rgb);
  const output = await session.run({
    [session.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 80, 80]),
  });
  const score = realScore(output[session.outputNames[0]].data);
  return { score, modelHash, passed: score >= 0.9 };
}
async function assess(jpeg, box) {
  const [v2, v1] = await prepare();
  const [main, additional] = await Promise.all([
    single(jpeg, box, v2, 2.7),
    v1 ? single(jpeg, box, v1, 4) : null,
  ]);
  return {
    v2Passed: main.passed,
    ...main,
    v1se: additional,
    passed: main.passed && (!additional || additional.passed),
  };
}
module.exports = { dualEnabled, enabled, prepare, assess, crop, realScore, toModelInput };
