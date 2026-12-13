import { prisma } from "../lib/prisma";
import { encrypt, decrypt } from "../lib/local-template";
import { audit } from "../lib/security";
async function rotate() {
  const k = process.env.EPI_LOCAL_STORAGE_KEY,
    old = process.env.EPI_LOCAL_PREVIOUS_KEY;
  if (
    !k ||
    !old ||
    k === old ||
    ![k, old].every((x) => /^[0-9a-f]{64}$/i.test(x))
  )
    throw Error("Confira as chaves");
  const key = Buffer.from(k, "hex");
  const rows = await prisma.colaborador.findMany({
    where: { faceTemplate: { startsWith: "local7:" } },
    select: { id: true, empresaId: true, faceTemplate: true },
  });
  let count = 0;
  for (const { empresaId, id, faceTemplate } of rows) {
    const scope = JSON.stringify({ empresaId, colaboradorId: id });
    const value = decrypt(faceTemplate!, key, scope);
    if (process.argv.includes("--apply"))
      await prisma.$transaction(async (tx) => {
        const changed = await tx.colaborador.updateMany({
          where: { id, empresaId, faceTemplate },
          data: {
            faceTemplate: encrypt(value, key, scope),
            faceChallenge: null,
          },
        });
        if (!changed.count) throw Error("Concorrência. Repetir.");
        await audit(tx, {
          data: {
            empresaId,
            colaboradorId: id,
            evento: "ROTACAO_REFERENCIA",
            operador: "manutencao",
          },
        });
      });
    count++;
  }
  console.log(
    process.argv.includes("--apply") ? "Regravadas" : "Verificadas",
    count,
  );
}
rotate()
  .catch(() => {
    console.error("Rotação interrompida. Preserve as duas chaves.");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
