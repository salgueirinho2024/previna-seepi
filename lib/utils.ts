// Campos de TreinamentoRealizacao exceto `certificadoDados` (que é pesado — bytes do
// arquivo — e não deve ser buscado em listagens). Usado com `select` no Prisma no lugar
// de `omit` (que exige Prisma 5.16+; `select` funciona em qualquer versão).
export const treinamentoRealizacaoSemCertificadoSelect = {
  id: true,
  realizadoEm: true,
  validoAte: true,
  instrutor: true,
  observacao: true,
  certificadoTipo: true,
  certificadoNome: true,
  createdAt: true,
  empresaId: true,
  colaboradorId: true,
  treinamentoId: true,
} as const;

export function formatBRL(value: number | string) {
  const n = typeof value === "string" ? Number(value) : value;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatDate(date: Date | string | null | undefined) {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("pt-BR");
}

const brasilia = "America/Sao_Paulo";

export function formatEventDate(date: Date | string | null | undefined) {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return d.toLocaleDateString("pt-BR", { timeZone: brasilia });
}

export function formatDateTime(date: Date | string | null | undefined) {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return `${formatEventDate(d)} ${d.toLocaleTimeString("pt-BR", {
    timeZone: brasilia,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

export function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function daysUntil(date: Date | string) {
  const d = typeof date === "string" ? new Date(date) : date;
  const diff = d.getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

export const MOTIVOS_SOLICITACAO = [
  "Primeira entrega",
  "Troca periódica",
  "Gerenciamento",
  "Dano / Perda",
  "Substituição",
] as const;

export const MOTIVOS_DEVOLUCAO = [
  "Desligamento",
  "Recolhimento",
  "Troca de item",
  "Item danificado",
  "Outro",
] as const;

/** Classifica um item entregue de acordo com a data de próxima troca. */
export function trocaStatus(proximaTroca: Date | string, diasAviso: number): "vencida" | "atencao" | "ok" {
  const dias = daysUntil(proximaTroca);
  if (dias < 0) return "vencida";
  if (dias <= diasAviso) return "atencao";
  return "ok";
}

export function statusBadgeClasses(status: string) {
  switch (status) {
    case "entregue":
      return "bg-brand-100 text-brand-800";
    case "aprovada":
      return "bg-amber-500/10 text-amber-600";
    case "cancelada":
      return "bg-red-100 text-red-700";
    default:
      return "bg-ink-100 text-ink-700";
  }
}

/** Classifica a situação de um treinamento de um colaborador. */
export type TreinamentoStatus = "pendente" | "vencido" | "atencao" | "ok" | "sem_vencimento";

export function treinamentoStatusBadgeClasses(status: TreinamentoStatus) {
  switch (status) {
    case "pendente":
      return "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400";
    case "vencido":
      return "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400";
    case "atencao":
      return "bg-amber-500/10 text-amber-600 dark:text-amber-400";
    case "sem_vencimento":
      return "bg-ink-100 text-ink-700 dark:text-ink-800";
    default:
      return "bg-brand-100 text-brand-800";
  }
}

export function treinamentoStatusLabel(status: TreinamentoStatus) {
  switch (status) {
    case "pendente":
      return "Pendente";
    case "vencido":
      return "Vencido";
    case "atencao":
      return "A vencer";
    case "sem_vencimento":
      return "Sem vencimento";
    default:
      return "Em dia";
  }
}

export function statusLabel(status: string) {
  switch (status) {
    case "entregue":
      return "Entregue";
    case "aprovada":
      return "Aprovada";
    case "cancelada":
      return "Cancelada";
    default:
      return "Pendente";
  }
}
