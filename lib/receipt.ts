import { createHash, createHmac } from "node:crypto";

import { acceptance } from "./acceptance";
export const receiptTerm = acceptance.text;

type Delivery = {
  id: string;
  empresaId: string;
  entregueEm: Date;
  empresa: { nome: string; cnpj: string | null };
  itens: {
    id: string;
    quantidade: number;
    proximaTroca: Date | null;
    item: { nome: string; ca: string | null };
  }[];
};

type Employee = { id: string; nome: string; matricula: string | null };

export function receipt(delivery: Delivery, employee: Employee, terms: typeof acceptance = acceptance) {
  return {
    version: 3,
    acceptance: terms,
    entregaId: delivery.id,
    empresaId: delivery.empresaId,
    empresa: delivery.empresa.nome,
    cnpj: delivery.empresa.cnpj,
    colaboradorId: employee.id,
    nome: employee.nome,
    matricula: employee.matricula,
    entregueEm: delivery.entregueEm,
    term: terms.text,
    itens: [...delivery.itens].sort((a, b) => a.id.localeCompare(b.id)).map((i) => ({
      nome: i.item.nome,
      ca: i.item.ca,
      quantidade: i.quantidade,
      proximaTroca: i.proximaTroca,
    })),
  };
}

export function reviewSeal(snapshot: ReturnType<typeof receipt>, operator: string, secret: string) {
  return createHmac("sha256", secret)
    .update(JSON.stringify(["epi:review:v3", operator, snapshot])).digest("hex");
}

export function sealSignature(payload: string, key: string) {
  return {
    signatureDigest: createHash("sha256").update(payload).digest("hex"),
    signatureSeal: createHmac("sha256", key).update(payload).digest("hex"),
  };
}
