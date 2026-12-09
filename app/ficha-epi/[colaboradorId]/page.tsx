import FichaEpi from "../FichaEpi";

export default async function FichaEpiPage({ params: paramsPromise }: { params: Promise<{ colaboradorId: string }> }) {
  const params = await paramsPromise;
  return <FichaEpi colaboradorId={params.colaboradorId} />;
}
