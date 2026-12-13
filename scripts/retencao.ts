import { prisma } from "../lib/prisma";
import { audit } from "../lib/security";
async function run() {
  await prisma.attemptBucket.deleteMany({
    where: { expires: { lt: new Date() } },
  });
  const policy = JSON.parse(process.env.EPI_LAB_RETENTION_JSON || "{}");
  for (const [empresaId, days] of Object.entries(policy)) {
    if (
      typeof days !== "number" ||
      !Number.isInteger(days) ||
      days < 1 ||
      days > 3650
    )
      throw Error();
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.labTrial.deleteMany({
        where: {
          empresaId,
          created: { lt: new Date(Date.now() - days * 86400000) },
        },
      });
      if (count)
        await audit(tx, {
          data: {
            empresaId,
            colaboradorId: "LAB",
            evento: "DESCARTE_LAB",
            motivo: count + " testes após " + days + " dias",
          },
        });
    });
  }
}
run()
  .catch(() => {
    console.error("Falha de retenção");
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
