export const acceptance = {
  version: "EPI-2026-12-13.1",
  text: "Escolho a assinatura eletrônica para esta entrega. Conferi os EPIs, os números de CA e as quantidades e confirmo que recebi os itens desta ficha.",
  notice: "O reconhecimento facial é opcional. O FACEIO processa a imagem para identificar você. A empresa registra a entrega, o método, o operador e os horários. Você pode assinar em papel, pedir uma cópia ou informar divergências ao responsável pela entrega.",
} as const;

export function hasCA(value?: string | null) {
  return !!value && /^\s*(?:CA\s*[:.-]?\s*)?\d+(?:\.\d{3})*\s*$/i.test(value) && /[1-9]/.test(value);
}
