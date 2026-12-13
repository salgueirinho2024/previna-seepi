import { pdfHash } from "./pdf-crypto";
import { verify } from "./evidence-pdf.cjs";
import { certificate } from "./archive";
export function verifyFile(
  e: {
    payloadOriginalUTF8: string;
    signatureSeal: string;
    sha256: string;
    arquivoPDF: { sha256: string; certificadoSha256: string };
  },
  file: Uint8Array,
) {
  const p = JSON.parse(e.payloadOriginalUTF8);
  const sha = pdfHash(file);
  if (
    !verify(
      e.payloadOriginalUTF8,
      e.sha256,
      e.signatureSeal,
      process.env.EPI_SIGNATURE_SECRET,
    ) ||
    sha !== e.arquivoPDF?.sha256 ||
    e.arquivoPDF.certificadoSha256 !==
      certificate(p.empresaId, p.entregaId, e.sha256, sha)
  )
    throw Error("Documento divergente ou sem selo verificável");
  return sha;
}
