const { createHash } = require("node:crypto");
function quality(rgb, box) {
  const x = Math.max(0, Math.floor(box.x)),
    y = Math.max(0, Math.floor(box.y)),
    w = Math.min(320 - x, Math.floor(box.width)),
    h = Math.min(320 - y, Math.floor(box.height));
  if (w < 86 || h < 90) return "Aproxime o rosto e centralize na moldura.";
  if (w > 290 || h > 306 || x < 3 || y < 3 || x + w > 317 || y + h > 317)
    return "Afaste um pouco a câmera e centralize todo o rosto.";
  let sum = 0,
    sq = 0,
    n = 0,
    edge = 0;
  for (let j = y + 2; j < y + h - 1; j += 2)
    for (let i = x + 2; i < x + w - 1; i += 2) {
      const p = (j * 320 + i) * 3,
        v = (rgb[p] * 3 + rgb[p + 1] * 6 + rgb[p + 2]) / 10;
      sum += v;
      sq += v * v;
      n++;
      edge += Math.abs(rgb[p + 1] - rgb[p - 2]);
    }
  if (sum / n < 43) return "Aumente a luz frontal.";
  if (sum / n > 224) return "Reduza a luz direta no rosto.";
  if (sq / n - (sum / n) ** 2 < 90 || edge / n < 1.1)
    return "Imagem sem definição. Limpe a lente e aguarde o foco.";
  return null;
}
function fingerprint(rgb) {
  return createHash("sha256").update(rgb).digest("hex");
}
module.exports = { quality, fingerprint };
