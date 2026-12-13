export async function autoReceipt(id: string, digest: string) {
  const field = document.getElementById("receipt-email-" + id) as HTMLInputElement | null;
  const confirm = document.getElementById("receipt-confirm-" + id) as HTMLInputElement | null;
  if (!field || !confirm?.checked) return;
  confirm.checked = false;
  const email = field.value.trim();
  if (!email || !field.checkValidity() || !/^[a-f0-9]{64}$/.test(digest)) {
    window.alert("Assinatura registrada. Confira o endereço e emita o comprovante na ficha.");
    return;
  }
  field.value = "";
  try {
    const response = await fetch("/api/comprovante", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "issue", digest, email }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (!/^\d{10}$/.test(result.pin)) throw Error();
    window.alert("Assinatura registrada. " +
      (result.sent ? "Link aceito pelo serviço de e-mail." : "Envio não confirmado. Forneça o link da ficha pessoalmente.") +
      " Entregue separadamente o código de uso único " + result.pin + " (10 minutos).");
  } catch {
    window.alert("Assinatura registrada. Confira o envio na auditoria e, se necessário, emita outro código pela ficha.");
  }
}
