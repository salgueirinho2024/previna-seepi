"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requireSession } from "@/lib/session";

const configuracoesSchema = z.object({
  diasAvisoTreinamento: z.coerce.number().int().min(1, "Informe ao menos 1 dia"),
});

export type ConfiguracoesTreinamentoFormState = { error?: string; success?: boolean };

export async function updateConfiguracoesTreinamento(
  _prev: ConfiguracoesTreinamentoFormState,
  formData: FormData
): Promise<ConfiguracoesTreinamentoFormState> {
  const session = await requireSession();

  const parsed = configuracoesSchema.safeParse({
    diasAvisoTreinamento: formData.get("diasAvisoTreinamento"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  await prisma.empresa.update({
    where: { id: session.user.empresaId },
    data: { diasAvisoTreinamento: parsed.data.diasAvisoTreinamento },
  });

  revalidatePath("/treinamentos");
  revalidatePath("/treinamentos/configuracoes");
  return { success: true };
}

const catalogoSchema = z.object({
  nome: z.string().min(2, "Informe o nome do treinamento"),
  norma: z.string().optional(),
  descricao: z.string().optional(),
  cargaHorariaHoras: z.coerce.number().int().min(0).optional(),
  periodicidadeDias: z.coerce.number().int().min(0).optional(),
});

export type TreinamentoFormState = { error?: string };

function parseCatalogoForm(formData: FormData) {
  return catalogoSchema.safeParse({
    nome: formData.get("nome"),
    norma: formData.get("norma") || undefined,
    descricao: formData.get("descricao") || undefined,
    cargaHorariaHoras: formData.get("cargaHorariaHoras") || undefined,
    periodicidadeDias: formData.get("periodicidadeDias") || undefined,
  });
}

export async function criarTreinamento(
  _prev: TreinamentoFormState,
  formData: FormData
): Promise<TreinamentoFormState> {
  const session = await requireSession();
  const parsed = parseCatalogoForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  await prisma.treinamentoCatalogo.create({
    data: {
      ...parsed.data,
      empresaId: session.user.empresaId,
    },
  });

  revalidatePath("/treinamentos");
  revalidatePath("/treinamentos/catalogo");
  redirect("/treinamentos/catalogo");
}

export async function atualizarTreinamento(
  id: string,
  _prev: TreinamentoFormState,
  formData: FormData
): Promise<TreinamentoFormState> {
  const session = await requireSession();
  const parsed = parseCatalogoForm(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  await prisma.treinamentoCatalogo.updateMany({
    where: { id, empresaId: session.user.empresaId },
    data: parsed.data,
  });

  revalidatePath("/treinamentos");
  revalidatePath("/treinamentos/catalogo");
  redirect("/treinamentos/catalogo");
}

export async function excluirTreinamento(id: string) {
  "use server";
  const session = await requireSession();
  await prisma.treinamentoCatalogo.deleteMany({
    where: { id, empresaId: session.user.empresaId },
  });
  revalidatePath("/treinamentos");
  revalidatePath("/treinamentos/catalogo");
  redirect("/treinamentos/catalogo");
}

const TIPOS_CERTIFICADO_ACEITOS = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const TAMANHO_MAXIMO_CERTIFICADO = 10 * 1024 * 1024; // 10MB

/** Lê o arquivo de certificado (se houver) e devolve os bytes prontos para salvar no banco (Neon). */
async function lerCertificado(
  file: File | null
): Promise<{ dados: Buffer; tipo: string; nome: string } | null | { error: string }> {
  if (!file || file.size === 0) return null;
  if (!TIPOS_CERTIFICADO_ACEITOS.includes(file.type)) {
    return { error: "Certificado deve ser um PDF, JPG, PNG ou WEBP." };
  }
  if (file.size > TAMANHO_MAXIMO_CERTIFICADO) {
    return { error: "Certificado muito grande (máximo 10MB)." };
  }
  const dados = Buffer.from(await file.arrayBuffer());
  return { dados, tipo: file.type, nome: file.name };
}

const realizacaoSchema = z.object({
  colaboradorIds: z.array(z.string().min(1)).min(1, "Selecione pelo menos um colaborador"),
  treinamentoId: z.string().min(1, "Selecione o treinamento"),
  realizadoEm: z.string().min(1, "Informe a data de realização"),
  instrutor: z.string().optional(),
  observacao: z.string().optional(),
});

export type RealizacaoFormState = { error?: string };

/**
 * Registra que um colaborador realizou (ou renovou) um treinamento.
 * validoAte é calculado automaticamente a partir da periodicidadeDias do catálogo,
 * contando a partir da data de realização informada.
 */
export async function registrarRealizacao(
  _prev: RealizacaoFormState,
  formData: FormData
): Promise<RealizacaoFormState> {
  const session = await requireSession();
  const empresaId = session.user.empresaId;

  const parsed = realizacaoSchema.safeParse({
    colaboradorIds: [...new Set(formData.getAll("colaboradorId"))],
    treinamentoId: formData.get("treinamentoId"),
    realizadoEm: formData.get("realizadoEm"),
    instrutor: formData.get("instrutor") || undefined,
    observacao: formData.get("observacao") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  const [totalColaboradores, treinamento] = await Promise.all([
    prisma.colaborador.count({ where: { id: { in: parsed.data.colaboradorIds }, empresaId } }),
    prisma.treinamentoCatalogo.findFirst({ where: { id: parsed.data.treinamentoId, empresaId } }),
  ]);
  if (totalColaboradores !== parsed.data.colaboradorIds.length) return { error: "Há colaboradores inválidos na seleção." };
  if (!treinamento) return { error: "Treinamento inválido." };

  const certificadoFile = formData.get("certificado");
  if (totalColaboradores > 1 && certificadoFile instanceof File && certificadoFile.size > 0) {
    return { error: "Anexe o certificado individual no registro de cada participante." };
  }
  const certificado = await lerCertificado(certificadoFile instanceof File ? certificadoFile : null);
  if (certificado && "error" in certificado) return { error: certificado.error };

  const realizadoEm = new Date(parsed.data.realizadoEm);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.data.realizadoEm) || !Number.isFinite(realizadoEm.getTime())
    || realizadoEm.toISOString().slice(0, 10) !== parsed.data.realizadoEm) {
    return { error: "Informe uma data de realização válida." };
  }
  const validoAte = treinamento.periodicidadeDias
    ? new Date(realizadoEm.getTime() + treinamento.periodicidadeDias * 86400000)
    : null;

  const { colaboradorIds } = parsed.data;
  const totalRegistrado = await prisma.$transaction(async (tx) => {
    // Serializa o registro da mesma turma para evitar duplicatas em reenvios simultâneos.
    const chave = `${empresaId}:${treinamento.id}:${parsed.data.realizadoEm}`;
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${chave}, 0))`;
    const existentes = await tx.treinamentoRealizacao.findMany({
      where: {
        empresaId,
        treinamentoId: treinamento.id,
        colaboradorId: { in: colaboradorIds },
        realizadoEm: { gte: realizadoEm, lt: new Date(realizadoEm.getTime() + 86400000) },
      },
      select: { colaboradorId: true },
    });
    const registrados = new Set(existentes.map((r) => r.colaboradorId));
    const novos = colaboradorIds.filter((id) => !registrados.has(id));
    if (!novos.length) return 0;

    const result = await tx.treinamentoRealizacao.createMany({
      data: novos.map((colaboradorId) => ({
        empresaId,
        colaboradorId,
        treinamentoId: treinamento.id,
        realizadoEm,
        validoAte,
        instrutor: parsed.data.instrutor,
        observacao: parsed.data.observacao,
        certificadoDados: certificado?.dados,
        certificadoTipo: certificado?.tipo,
        certificadoNome: certificado?.nome,
      })),
    });
    return result.count;
  });

  if (!totalRegistrado) return { error: "Os participantes selecionados já têm este treinamento registrado nessa data." };
  revalidatePath("/treinamentos");
  revalidatePath("/treinamentos/relatorios");
  revalidatePath("/colaboradores/[id]", "page");
  redirect(`/treinamentos?registrados=${totalRegistrado}&existentes=${colaboradorIds.length - totalRegistrado}`);
}

export type CertificadoFormState = { error?: string; success?: boolean };

/** Anexa (ou substitui) o certificado de um registro de treinamento já existente. */
export async function anexarCertificado(
  realizacaoId: string,
  _prev: CertificadoFormState,
  formData: FormData
): Promise<CertificadoFormState> {
  const session = await requireSession();
  const empresaId = session.user.empresaId;

  const realizacao = await prisma.treinamentoRealizacao.findFirst({ where: { id: realizacaoId, empresaId } });
  if (!realizacao) return { error: "Registro não encontrado." };

  const certificadoFile = formData.get("certificado");
  if (!(certificadoFile instanceof File) || certificadoFile.size === 0) {
    return { error: "Selecione um arquivo." };
  }
  const certificado = await lerCertificado(certificadoFile);
  if (!certificado) return { error: "Selecione um arquivo." };
  if ("error" in certificado) return { error: certificado.error };

  await prisma.treinamentoRealizacao.update({
    where: { id: realizacaoId },
    data: {
      certificadoDados: certificado.dados,
      certificadoTipo: certificado.tipo,
      certificadoNome: certificado.nome,
    },
  });

  revalidatePath(`/colaboradores/${realizacao.colaboradorId}`);
  revalidatePath("/treinamentos/relatorios");
  return { success: true };
}

/** Exclui um registro de realização lançado por engano. */
export async function excluirRealizacao(id: string) {
  const session = await requireSession();
  const empresaId = session.user.empresaId;

  const realizacao = await prisma.treinamentoRealizacao.findFirst({ where: { id, empresaId } });
  if (!realizacao) return;

  await prisma.treinamentoRealizacao.delete({ where: { id } });

  revalidatePath("/treinamentos");
  revalidatePath(`/colaboradores/${realizacao.colaboradorId}`);
}
