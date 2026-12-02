import FichaEpi from "../../FichaEpi";

export default function FichaEntregaEpiPage({
  params,
}: {
  params: { colaboradorId: string; entregaId: string };
}) {
  return <FichaEpi colaboradorId={params.colaboradorId} entregaId={params.entregaId} />;
}
