import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

export async function GET(_req: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const session = await requireSession();
  const ficha = await prisma.fichaEpiAssinada.findFirst({
    where: { entregaId: params.id, entrega: { empresaId: session.user.empresaId } },
    select: { dados: true, tipo: true },
  });
  if (!ficha) return new NextResponse("Ficha assinada não encontrada.", { status: 404 });

  const extensoes: Record<string, string> = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  return new NextResponse(new Uint8Array(ficha.dados), {
    headers: {
      "Content-Type": ficha.tipo,
      "Content-Disposition": `attachment; filename="ficha-epi-assinada.${extensoes[ficha.tipo] ?? "bin"}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
