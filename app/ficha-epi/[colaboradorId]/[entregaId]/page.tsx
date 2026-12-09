import FichaEpi from "../../FichaEpi";

export default async function FichaEntregaEpiPage({
  params: paramsPromise,
}: {
  params: Promise<{ colaboradorId: string; entregaId: string }>;
}) {
  const params = await paramsPromise;
  return <FichaEpi colaboradorId={params.colaboradorId} entregaId={params.entregaId} />;
}
