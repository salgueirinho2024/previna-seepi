import { timingSafeEqual } from "node:crypto";
import { limit } from "@/lib/security";
export const runtime = "nodejs";
export const maxDuration = 30;
export async function POST(req: Request) {
  const secret = process.env.EPI_MONITOR_TOKEN;
  const auth = Buffer.from(req.headers.get("authorization") ?? "");
  if (
    !secret ||
    secret.length < 32 ||
    auth.length !== Buffer.byteLength("Bearer " + secret) ||
    !timingSafeEqual(auth, Buffer.from("Bearer " + secret))
  )
    return new Response(null, { status: 404 });
  try {
    if (!(await limit("monitor:health", 4, 1)))
      return new Response(null, { status: 429 });
    const pad = await import("@/lib/local-pad.cjs");
    if (!pad.dualEnabled())
      throw Error();
    const sharp = (await import("sharp")).default;
    const buffer = await sharp({
      create: { width: 320, height: 320, channels: 3, background: "#777777" },
    })
      .jpeg()
      .toBuffer();
    const frame = buffer.toString("base64");
    const { analyze } = await import("@/lib/local-inference.cjs");
    const r = await pad.assess(frame, {
      x: 80,
      y: 80,
      width: 160,
      height: 160,
    });
    if (
      !r.v1se ||
      !Number.isFinite(r.score) ||
      !Number.isFinite(r.v1se.score) ||
      (await analyze(frame))
    )
      throw Error();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
