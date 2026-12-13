"use server";

import { audit, recordEvent, limit } from "@/lib/security";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";
import { addDays } from "@/lib/utils";

const schema = z.object({
  colaboradorId: z.string().min(1, "Selecione um colaborador"),
  motivo: z.string().min(1, "Selecione o motivo"),
  itemIds: z.array(z.string()).min(1, "Selecione ao menos um item"),
  quantidades: z.array(z.coerce.number().int().min(1)),
});

export type SolicitacaoFormState = { error?: string };

export async function createSolicitacao(
  _prev: SolicitacaoFormState,
  formData: FormData,
): Promise<SolicitacaoFormState> {
  const session = await requireSession();

  const itemIds = formData.getAll("itemId").map(String);
  const quantidades = formData.getAll("quantidade").map(String);

  const parsed = schema.safeParse({
    colaboradorId: formData.get("colaboradorId"),
    motivo: formData.get("motivo"),
    itemIds,
    quantidades,
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  const colaborador = await prisma.colaborador.findFirst({
    where: { id: parsed.data.colaboradorId, empresaId: session.user.empresaId },
  });
  if (!colaborador) return { error: "Colaborador inválido." };

  const solicitacao = await prisma.solicitacao.create({
    data: {
      empresaId: session.user.empresaId,
      colaboradorId: colaborador.id,
      motivo: parsed.data.motivo,
      status: "pendente",
      itens: {
        create: parsed.data.itemIds.map((itemId, i) => ({
          itemId,
          quantidade: parsed.data.quantidades[i] ?? 1,
        })),
      },
    },
  });

  revalidatePath("/solicitacoes");
  redirect(`/solicitacoes/${solicitacao.id}`);
}

export async function aprovarSolicitacao(id: string) {
  const session = await requireSession();
  await prisma.solicitacao.updateMany({
    where: { id, empresaId: session.user.empresaId, status: "pendente" },
    data: { status: "aprovada" },
  });
  revalidatePath(`/solicitacoes/${id}`);
  revalidatePath("/solicitacoes");
}

export async function cancelarSolicitacao(id: string) {
  const session = await requireSession();
  await prisma.solicitacao.updateMany({
    where: { id, empresaId: session.user.empresaId, entrega: null },
    data: { status: "cancelada" },
  });
  revalidatePath(`/solicitacoes/${id}`);
  revalidatePath("/solicitacoes");
}

/** Desfaz um cancelamento feito por engano, voltando a entrega para "pendente". */
export async function reabrirSolicitacao(id: string) {
  const session = await requireSession();
  await prisma.solicitacao.updateMany({
    where: { id, empresaId: session.user.empresaId, status: "cancelada" },
    data: { status: "pendente" },
  });
  revalidatePath(`/solicitacoes/${id}`);
  revalidatePath("/solicitacoes");
}

/**
 * Desfaz uma entrega já efetuada por engano: devolve a quantidade ao estoque,
 * apaga o registro de entrega e volta a solicitação para "aprovada".
 */
export async function desfazerEntrega(id: string) {
  const session = await requireSession();
  const empresaId = session.user.empresaId;

  const employee = await removerPendente(id, empresaId, false);
  if (!employee) return;
  revalidatePath(`/solicitacoes/${id}`);
  atualizarListas(employee);
}

function atualizarListas(id: string) {
  revalidatePath("/solicitacoes");
  revalidatePath("/inventario");
  revalidatePath(`/colaboradores/${id}`);
  revalidatePath("/dashboard");
}

async function removerPendente(
  id: string,
  empresaId: string,
  excluir: boolean,
) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Solicitacao" WHERE id=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
    await tx.$queryRaw`SELECT id FROM "Entrega" WHERE "solicitacaoId"=${id} AND "empresaId"=${empresaId} FOR UPDATE`;
    const s = await tx.solicitacao.findFirst({
      where: { id, empresaId },
      include: {
        entrega: {
          include: {
            itens: true,
            fichaAssinada: { select: { entregaId: true } },
          },
        },
      },
    });
    if (!s) return;
    const e = s.entrega;
    if (!e && !excluir) return;
    if (e) {
      if (
        e.empresaId !== empresaId ||
        e.assinado ||
        e.signaturePayload !== null ||
        e.fichaAssinada
      )
        return;
      for (const item of e.itens) {
        const changed = await tx.itemEPI.updateMany({
          where: { id: item.itemId, empresaId },
          data: { estoqueAtual: { increment: item.quantidade } },
        });
        if (changed.count !== 1) throw new Error("Estoque indisponível.");
      }
      await tx.entrega.delete({ where: { id: e.id } });
    }
    if (excluir) await tx.solicitacao.delete({ where: { id } });
    else
      await tx.solicitacao.update({
        where: { id },
        data: { status: "aprovada" },
      });
    return s.colaboradorId;
  });
}

export async function excluirSolicitacao(id: string) {
  const session = await requireSession();
  const employee = await removerPendente(id, session.user.empresaId, true);
  if (!employee) return;
  atualizarListas(employee);
  redirect("/solicitacoes");
}

/** Efetuar a entrega: baixa o estoque, cria o registro de Entrega e calcula a próxima troca de cada item. */
export async function efetuarEntrega(id: string) {
  const session = await requireSession();
  const empresaId = session.user.empresaId;

  const solicitacao = await prisma.solicitacao.findFirst({
    where: { id, empresaId },
    include: { itens: { include: { item: true } } },
  });
  if (
    !solicitacao ||
    solicitacao.status === "entregue" ||
    solicitacao.status === "cancelada"
  )
    return;

  await prisma.$transaction(async (tx) => {
    const entrega = await tx.entrega.create({
      data: {
        empresaId,
        solicitacaoId: solicitacao.id,
        colaboradorId: solicitacao.colaboradorId,
        itens: {
          create: solicitacao.itens.map((si) => ({
            itemId: si.itemId,
            quantidade: si.quantidade,
            proximaTroca: si.item.periodicidadeDias
              ? addDays(new Date(), si.item.periodicidadeDias)
              : null,
          })),
        },
      },
    });

    for (const si of solicitacao.itens) {
      await tx.itemEPI.update({
        where: { id: si.itemId },
        data: { estoqueAtual: { decrement: si.quantidade } },
      });
    }

    await tx.solicitacao.update({
      where: { id: solicitacao.id },
      data: { status: "entregue" },
    });
    return entrega;
  });

  revalidatePath(`/solicitacoes/${id}`);
  revalidatePath("/solicitacoes");
  revalidatePath("/inventario");
  revalidatePath(`/colaboradores/${solicitacao.colaboradorId}`);
  revalidatePath("/dashboard");
}

/** Confirmação manual — coletada no papel e apenas confirmada aqui. */
export async function assinarEntrega(entregaId: string) {
  const session = await requireSession();
  const entrega = await prisma.entrega.findFirst({
    where: { id: entregaId, empresaId: session.user.empresaId },
  });
  if (!entrega || entrega.signaturePayload) return;

  await prisma.$transaction(async (tx) => {
    const changed = await tx.entrega.updateMany({
      where: {
        id: entregaId,
        empresaId: session.user.empresaId,
        assinado: false,
        signaturePayload: null,
      },
      data: {
        assinado: true,
        assinaturaTipo: "manual",
        assinadoEm: new Date(),
      },
    });
    if (changed.count)
      await audit(tx, {
        data: {
          empresaId: session.user.empresaId,
          colaboradorId: entrega.colaboradorId,
          entregaId,
          operador: session.user.id,
          evento: "MANUAL_CONFIRMADA",
        },
      });
  });

  revalidatePath(`/solicitacoes/${entrega.solicitacaoId}`);
  revalidatePath("/dashboard");
  revalidatePath(`/colaboradores/${entrega.colaboradorId}`);
}

export type FichaAssinadaFormState = { error?: string; success?: boolean };

export async function anexarFichaAssinada(
  entregaId: string,
  _prev: FichaAssinadaFormState,
  formData: FormData,
): Promise<FichaAssinadaFormState> {
  const session = await requireSession();
  const entrega = await prisma.entrega.findFirst({
    where: { id: entregaId, empresaId: session.user.empresaId },
    select: { solicitacaoId: true },
  });
  if (!entrega) return { error: "Entrega não encontrada." };

  const arquivo = formData.get("fichaAssinada");
  if (!(arquivo instanceof File) || arquivo.size === 0)
    return { error: "Selecione um arquivo." };
  if (arquivo.size > 3 * 1024 * 1024)
    return { error: "O arquivo deve ter até 3 MB." };

  const dados = Buffer.from(await arquivo.arrayBuffer());
  const assinaturas: Record<string, boolean> = {
    "application/pdf": dados.subarray(0, 5).equals(Buffer.from("%PDF-")),
    "image/jpeg": dados.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
    "image/png": dados
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    "image/webp":
      dados.subarray(0, 4).equals(Buffer.from("RIFF")) &&
      dados.subarray(8, 12).equals(Buffer.from("WEBP")),
  };
  if (assinaturas[arquivo.type] !== true)
    return { error: "Envie um PDF, JPG, PNG ou WEBP válido." };

  const ficha = { dados, tipo: arquivo.type, nome: arquivo.name.slice(0, 200) };
  const saved = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Entrega" WHERE id=${entregaId} AND "empresaId"=${session.user.empresaId} FOR UPDATE`;
    const target = await tx.entrega.findFirst({
      where: {
        id: entregaId,
        empresaId: session.user.empresaId,
        signaturePayload: null,
        fichaAssinada: null,
      },
      select: { id: true },
    });
    if (!target) return false;
    await tx.fichaEpiAssinada.create({ data: { entregaId, ...ficha } });
    return true;
  });
  if (!saved)
    return {
      error:
        "A entrega já contém uma assinatura eletrônica ou anexo protegido.",
    };

  revalidatePath(`/solicitacoes/${entrega.solicitacaoId}`);
  return { success: true };
}
