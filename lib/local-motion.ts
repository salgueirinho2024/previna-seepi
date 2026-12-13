export const poses = {
  center: "Olhe naturalmente para a câmera",
  left: "← Vire um pouco para a sua esquerda",
  right: "Vire um pouco para a sua direita →",
  open: "De frente, abra bem a boca",
};
export type Pose = keyof typeof poses;
export function matches(
  p: { x: number; y: number }[],
  pose: Pose,
  capture = false,
) {
  // Margem de captura para diferenças entre os motores do navegador e servidor.
  const margin = capture ? 0.012 : 0;
  if (p.length !== 68) return false;
  const a = p[36],
    b = p[45],
    w = b.x - a.x;
  if (
    w < (capture ? 66 : 60) ||
    Math.abs(b.y - a.y) > (capture ? 0.24 : 0.27) * w
  )
    return false;
  const turn = (p[30].x - (a.x + b.x) / 2) / w;
  if (pose === "center") return Math.abs(turn) < 0.105 - margin;
  const gap = (p[66].y - p[62].y) / w;
  if (pose === "left") return turn > 0.16 + margin;
  if (pose === "right") return turn < -0.16 - margin;
  return (
    Math.abs(turn) < 0.105 - margin &&
    (pose === "open" ? gap > 0.105 + margin : gap < 0.065 - margin)
  );
}
export function similar(a: number[], b: number[]) {
  return (
    a.length === 128 &&
    b.length === 128 &&
    Math.hypot(...a.map((x, i) => x - b[i])) < 0.49
  );
}
