const tf = require("@tensorflow/tfjs"),
  wasm = require("@tensorflow/tfjs-backend-wasm");
const api = require("@vladmandic/face-api/dist/face-api.node-wasm.js"),
  sharp = require("sharp");
let ready;
async function init() {
  wasm.setWasmPaths(
    process.cwd() + "/node_modules/@tensorflow/tfjs-backend-wasm/dist/",
  );
  wasm.setThreadsCount(1);
  if (!(await tf.setBackend("wasm"))) throw Error("wasm");
  await tf.ready();
  for (const net of [
    api.nets.tinyFaceDetector,
    api.nets.faceLandmark68Net,
    api.nets.faceRecognitionNet,
  ])
    await net.loadFromDisk(
      process.cwd() + "/node_modules/@vladmandic/face-api/model",
    );
}
exports.analyze = async function (data) {
  await (ready ??= init().catch((e) => {
    ready = null;
    throw e;
  }));
  const img = sharp(Buffer.from(data, "base64"), { limitInputPixels: 102400 });
  const meta = await img.metadata();
  if (meta.format !== "jpeg" || meta.width !== 320 || meta.height !== 320)
    return null;
  const pixels = await img.removeAlpha().toColourspace("srgb").raw().toBuffer();
  const tensor = tf.tensor3d(new Uint8Array(pixels), [320, 320, 3], "int32");
  try {
    const faces = await api
      .detectAllFaces(
        tensor,
        new api.TinyFaceDetectorOptions({
          inputSize: 320,
          scoreThreshold: 0.4,
        }),
      )
      .withFaceLandmarks()
      .withFaceDescriptors();
    if (faces.length !== 1) return null;
    const { quality, fingerprint } = require("./quality.cjs");
    return {
      problem: quality(pixels, faces[0].detection.box),
      pixelId: fingerprint(pixels),
      light: pixels.reduce((s, v) => s + v, 0) / pixels.length,
      points: faces[0].landmarks.positions,
      box: {
        x: faces[0].detection.box.x,
        y: faces[0].detection.box.y,
        width: faces[0].detection.box.width,
        height: faces[0].detection.box.height,
      },
      vector: Array.from(faces[0].descriptor),
    };
  } finally {
    tensor.dispose();
  }
};
