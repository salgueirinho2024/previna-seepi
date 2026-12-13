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
