export const acceptance = {
  version: "EPI-2026-12-13.2",
  text: "Escolho a assinatura eletrônica para esta entrega. Conferi os EPIs, os números de CA e as quantidades e confirmo que recebi os itens desta ficha.",
  notice:
    "O reconhecimento facial é opcional. O PIN individual é uma alternativa à biometria. A empresa registra a entrega, o método, o operador e os horários. Você pode assinar em papel, pedir uma cópia ou informar divergências ao responsável pela entrega.",
};

export function hasCA(value?: string | null) {
  return (
    !!value &&
    /^\s*(?:CA\s*[:.-]?\s*)?\d+(?:\.\d{3})*\s*$/i.test(value) &&
    /[1-9]/.test(value)
  );
}

export const diditAcceptance = {
  version: "EPI-DIDIT-01",
  text: acceptance.text,
  notice:
    "A Didit processa sua imagem para verificar presença e comparar seu rosto com a referência cadastrada. Cada entrega usa uma nova sessão. A empresa guarda o resultado, a referência da sessão e os horários. Você pode escolher a ficha em papel, contestar o resultado ou solicitar uma cópia.",
} as const;

export const localAcceptance = {
  version: "EPI-LOCAL-10",
  privacyVersion: "BIO-10",
  text: acceptance.text,
  notice:
    "Facial opcional. Cinco fotos são enviadas ao servidor do Previna-Se para conferência temporária. O sistema salva uma referência biométrica criptografada no cadastro, o resultado, a tentativa, o operador e os horários. A captura frontal compara a identidade, mas não comprova presença real nem possui prova de vida certificada. Você pode escolher PIN ou papel, solicitar revisão, cópia ou remoção do cadastro ao responsável.",
} as const;
