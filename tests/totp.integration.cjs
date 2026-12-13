const assert = require("node:assert/strict");
const { test } = require("node:test");
const { randomBytes } = require("node:crypto");
const bcrypt = require("bcryptjs");
const { prisma } = require("../lib/prisma.ts");
const { authOptions } = require("../lib/auth.ts");
const { otp } = require("../lib/totp.ts");
test("Login administrativo com 2FA, consumo único e revogação por rotação", async () => {
  assert.equal(process.env.EPI_INTEGRATION_TEST, "true");
  assert.equal(new URL(process.env.DATABASE_URL).hostname, "127.0.0.1");
  try {
    const password = randomBytes(25).toString("hex");
    const user = await prisma.user.create({
      data: {
        empresaId: "teste-local",
        role: "admin",
        name: "Teste isolado",
        email: "totp@example.invalid",
        passwordHash: await bcrypt.hash(password, 10),
      },
    });
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    process.env.EPI_ADMIN_TOTP_JSON = JSON.stringify({ [user.id]: secret });
    const login = (code) =>
      authOptions.providers[0].options.authorize({
        email: user.email,
        password,
        otp: code,
      });
    assert.equal(await login(""), null);
    const code = otp(secret, Math.floor(Date.now() / 30000));
    const pair = await Promise.all([login(code), login(code)]);
    assert.equal(pair.filter(Boolean).length, 1);
    const token = await authOptions.callbacks.jwt({
      token: { sub: user.id },
      user: pair.find(Boolean),
    });
    const session = () =>
      authOptions.callbacks.session({ token, session: { user: {} } });
    assert.equal((await session()).user.id, user.id);
    process.env.EPI_ADMIN_TOTP_JSON = JSON.stringify({
      [user.id]: "A".repeat(32),
    });
    assert.equal((await session()).user.empresaId, undefined);
  } finally {
    await prisma.$disconnect();
  }
});
