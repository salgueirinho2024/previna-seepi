"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

const schema = z.object({
  nome: z.string().min(2, "Informe o nome do setor"),
  itemIds: z.array(z.string()).default([]),
  treinamentoIds: z.array(z.string()).default([]),
});

export type SetorFormState = { error?: string };

function parseForm(formData: FormData) {
  return schema.safeParse({
    nome: formData.get("nome"),
    itemIds: formData.getAll("itemId").map(String),
    treinamentoIds: formData.getAll("treinamentoId").map(String),
  });
}

function sufixoModulo(formData: FormData) {
  return formData.get("modulo") === "treinamentos" ? "?modulo=treinamentos" : "";
}

export async function createSetor(_prev: SetorFormState, formData: FormData): Promise<SetorFormState> {
  const session = await requireSession();
  const parsed = parseForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  await prisma.setor.create({
    data: {
      nome: parsed.data.nome,
      empresaId: session.user.empresaId,
      itensObrigatorios: {
        create: parsed.data.itemIds.map((itemId) => ({ itemId })),
      },
      treinamentosObrigatorios: {
        create: parsed.data.treinamentoIds.map((treinamentoId) => ({ treinamentoId })),
      },
    },
  });

  revalidatePath("/setores");
  revalidatePath("/treinamentos");
  redirect(`/setores${sufixoModulo(formData)}`);
}

/**
 * Atualiza um setor. Importante: como as telas de EPI e Treinamentos mostram
 * apenas a metade do formulário referente ao módulo em que o usuário está
 * (campo hidden "modulo"), aqui só mexemos na tabela correspondente a esse
 * módulo — assim editar os EPIs obrigatórios pela tela de EPI nunca apaga os
 * treinamentos obrigatórios já configurados pela tela de Treinamentos, e vice-versa.
 */
export async function updateSetor(
  id: string,
  _prev: SetorFormState,
  formData: FormData
): Promise<SetorFormState> {
  const session = await requireSession();
  const parsed = parseForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  const setor = await prisma.setor.findFirst({ where: { id, empresaId: session.user.empresaId } });
  if (!setor) return { error: "Setor não encontrado." };

  const modulo = formData.get("modulo") === "treinamentos" ? "treinamentos" : "epi";

  const atualizarNome = prisma.setor.update({ where: { id }, data: { nome: parsed.data.nome } });

  if (modulo === "treinamentos") {
    await prisma.$transaction([
      atualizarNome,
      prisma.setorTreinamento.deleteMany({ where: { setorId: id } }),
      prisma.setorTreinamento.createMany({
        data: parsed.data.treinamentoIds.map((treinamentoId) => ({ setorId: id, treinamentoId })),
      }),
    ]);
  } else {
    await prisma.$transaction([
      atualizarNome,
      prisma.setorItemEPI.deleteMany({ where: { setorId: id } }),
      prisma.setorItemEPI.createMany({
        data: parsed.data.itemIds.map((itemId) => ({ setorId: id, itemId })),
      }),
    ]);
  }

  revalidatePath("/setores");
  revalidatePath("/treinamentos");
  redirect(`/setores${sufixoModulo(formData)}`);
}

export async function deleteSetor(id: string, modulo?: string) {
  "use server";
  const session = await requireSession();
  await prisma.setor.deleteMany({ where: { id, empresaId: session.user.empresaId } });
  revalidatePath("/setores");
  revalidatePath("/treinamentos");
  redirect(`/setores${modulo === "treinamentos" ? "?modulo=treinamentos" : ""}`);
}
