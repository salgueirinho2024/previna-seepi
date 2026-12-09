import { NextResponse } from "next/server";
import { requireSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";

/** Serve o certificado de treinamento armazenado como bytes no banco (Neon). */
export async function GET(_req: Request, { params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = await paramsPromise;
  const session = await requireSession();

  const realizacao = await prisma.treinamentoRealizacao.findFirst({
    where: { id: params.id, empresaId: session.user.empresaId },
    select: { certificadoDados: true, certificadoTipo: true, certificadoNome: true },
  });

  if (!realizacao || !realizacao.certificadoDados) {
    return new NextResponse("Certificado não encontrado", { status: 404 });
  }

  const nomeArquivo = (realizacao.certificadoNome ?? "certificado").replace(/"/g, "");

  return new NextResponse(new Uint8Array(realizacao.certificadoDados), {
    status: 200,
    headers: {
      "Content-Type": realizacao.certificadoTipo ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${nomeArquivo}"`,
      "Cache-Control": "private, max-age=0, no-cache",
    },
  });
}
