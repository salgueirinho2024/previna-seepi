const fs = require("node:fs"),
  root = "node_modules/@vladmandic/face-api/",
  dest = "public/face-local/";
fs.mkdirSync(dest, { recursive: true });
for (const file of [
  "LICENSE",
  "dist/face-api.js",
  ...fs
    .readdirSync(root + "model")
    .filter((s) => /^(tiny_face_detector|face_landmark_68)_model/.test(s))
    .map((s) => "model/" + s),
])
  fs.copyFileSync(root + file, dest + file.split("/").pop());
// A implantação Node usa apenas CPU. Não incluir provedores opcionais de GPU.
if (process.platform === "linux" && process.arch === "x64") {
  for (const name of ["cuda", "tensorrt"]) {
    fs.rmSync(
      "node_modules/onnxruntime-node/bin/napi-v3/linux/x64/libonnxruntime_providers_" +
        name +
        ".so",
      { force: true },
    );
  }
}
