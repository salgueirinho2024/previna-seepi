import FichaEpi from "../FichaEpi";

export default function FichaEpiPage({ params }: { params: { colaboradorId: string } }) {
  return <FichaEpi colaboradorId={params.colaboradorId} />;
}
