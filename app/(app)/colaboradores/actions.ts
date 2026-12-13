"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

const schema = z.object({
  nome: z.string().min(2, "Informe o nome"),
  matricula: z.string().optional(),
  cpf: z.string().optional(),
  cargo: z.string().optional(),
  setorId: z.string().optional(),
  unidadeId: z.string().optional(),
});

export type ColaboradorFormState = { error?: string };

function parseForm(formData: FormData) {
  return schema.safeParse({
    nome: formData.get("nome"),
    matricula: formData.get("matricula") || undefined,
    cpf: formData.get("cpf") || undefined,
    cargo: formData.get("cargo") || undefined,
    setorId: formData.get("setorId") || undefined,
    unidadeId: formData.get("unidadeId") || undefined,
  });
}

function sufixoModulo(formData: FormData) {
  return formData.get("modulo") === "treinamentos"
    ? "?modulo=treinamentos"
    : "";
}

export async function createColaborador(
  _prev: ColaboradorFormState,
  formData: FormData,
): Promise<ColaboradorFormState> {
  const session = await requireSession();
  if (session.user.role !== "admin")
    return { error: "Somente administrador pode alterar cadastros." };
  const parsed = parseForm(formData);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  if (!(await validLinks(session.user.empresaId, parsed.data)))
    return { error: "Unidade ou setor indisponível." };
  await prisma.colaborador.create({
    data: { ...parsed.data, empresaId: session.user.empresaId },
  });

  revalidatePath("/colaboradores");
  redirect(`/colaboradores${sufixoModulo(formData)}`);
}

export async function updateColaborador(
  id: string,
  _prev: ColaboradorFormState,
  formData: FormData,
): Promise<ColaboradorFormState> {
  const session = await requireSession();
  if (session.user.role !== "admin")
    return { error: "Somente administrador pode alterar cadastros." };
  const parsed = parseForm(formData);
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  if (!(await validLinks(session.user.empresaId, parsed.data)))
    return { error: "Unidade ou setor indisponível." };
  await prisma.colaborador.updateMany({
    where: { id, empresaId: session.user.empresaId },
    data: parsed.data,
  });

  revalidatePath("/colaboradores");
  revalidatePath(`/colaboradores/${id}`);
  redirect(`/colaboradores/${id}${sufixoModulo(formData)}`);
}

export async function deleteColaborador(id: string, modulo?: string) {
  "use server";
  const session = await requireSession();
  if (session.user.role !== "admin") return;
  if (
    process.env.DIDIT_EMPRESA_ID === session.user.empresaId &&
    (await prisma.diditAttempt.findFirst({
      where: {
        empresaId: session.user.empresaId,
        colaboradorId: id,
        estado: { in: ["ATIVA", "VINCULADA"] },
      },
      select: { id: true },
    }))
  )
    return;
  await prisma.colaborador.deleteMany({
    where: {
      id,
      empresaId: session.user.empresaId,
      faceioFingerprint: null,
      faceTemplate: null,
      entregas: {
        none: {
          OR: [
            { assinado: true },
            { signaturePayload: { not: null } },
            { fichaAssinada: { isNot: null } },
          ],
        },
      },
    },
  });
  revalidatePath("/colaboradores");
  redirect(
    `/colaboradores${modulo === "treinamentos" ? "?modulo=treinamentos" : ""}`,
  );
}

async function validLinks(
  empresaId: string,
  data: { unidadeId?: string; setorId?: string },
) {
  if (
    data.unidadeId &&
    !(await prisma.unidade.findFirst({
      where: { empresaId, id: data.unidadeId },
    }))
  )
    return false;
  if (
    data.setorId &&
    !(await prisma.setor.findFirst({ where: { empresaId, id: data.setorId } }))
  )
    return false;
  return true;
}
