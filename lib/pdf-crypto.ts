import { createHash } from "node:crypto";

// Conferência de originais históricos, sem chave privada.
export const pdfHash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
