import { prisma } from "@/lib/prisma";
import { verify } from "@/lib/evidence-pdf.cjs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Validar ficha | Previna-se EPI", robots: { index: false, follow: false } };

export default async function Validar({ params: paramsPromise }: { params: Promise<{ codigo: string }> }) {
  const params = await paramsPromise;
  const code = params.codigo;
  const key = process.env.EPI_SIGNATURE_SECRET;
  const record = /^[a-f0-9]{64}$/.test(code) && key && key.length >= 32
    ? await prisma.entrega.findFirst({
      where: { signatureDigest: code, assinado: true },
      select: { signaturePayload: true, signatureSeal: true, id: true, empresaId: true, colaboradorId: true },
    }) : null;
  const verified = !!record && verify(record.signaturePayload, code, record.signatureSeal, key);
  const original = verified && record?.signaturePayload ? JSON.parse(record.signaturePayload) : null;
  const valid = !!original && original.entregaId === record?.id && original.empresaId === record?.empresaId &&
    original.colaboradorId === record?.colaboradorId;
  return (
    <main className="card mx-auto my-12 max-w-xl space-y-4 p-8">
      <h1 className="text-2xl font-bold">Validação da ficha de EPI</h1>
      <p>{valid ? "Registro eletrônico localizado com selo íntegro." : "Registro indisponível ou inválido."}</p>
      {valid && original.method === "LOCAL" && <p>Reconhecimento facial e teste experimental de movimentos sem certificação.</p> }
      {valid && original.method === "DIDIT" && <p>Assinatura facial com prova de vida passiva aprovada pela Didit.</p>}
      {valid && original.method === "FACEIO" && <p>Assinatura por reconhecimento facial.</p>}
      {valid && original.method === "FACEIO_PIN" && <p>Assinatura por reconhecimento facial e PIN.</p>}
      {valid && original.method === "FACE_PIN_PILOTO" &&
        <p>Registro histórico do piloto. A comparação facial foi experimental.</p>}
      {valid && <p className="break-all text-xs">SHA-256 {code}</p>}
      <p className="text-sm">O QR consulta o registro armazenado. Para conferir o conteúdo de uma cópia, solicite o PDF original ao responsável pela entrega.</p>
    </main>
  );
}
