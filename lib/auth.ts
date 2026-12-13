import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { limit } from "./security";
import { adminFactor, claimKey } from "./totp";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 28800 },
  pages: {
    signIn: "/login",
  },
  providers: [
    CredentialsProvider({
      name: "Credenciais",
      credentials: {
        email: { label: "E-mail", type: "email" },
        otp: { label: "Autenticador", type: "text" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) return null;

        if (
          credentials.email.length > 254 ||
          credentials.password.length > 256 ||
          !(await limit("login:" + credentials.email.toLowerCase().trim(), 20))
        )
          return null;
        const user = await prisma.user.findUnique({
          where: { email: credentials.email.toLowerCase().trim() },
          include: { empresa: true },
        });
        if (!user) return null;

        const valid = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );
        if (!valid) return null;
        const factor = adminFactor(user.id, user.role);
        if (factor) {
          const key = claimKey(user.id, factor.secret, credentials.otp || "");
          if (!key) return null;
          const inserted = await prisma.attemptBucket.createMany({
            data: [{ key, hits: 1, expires: new Date(Date.now() + 180000) }],
            skipDuplicates: true,
          });
          if (!inserted.count) return null;
        }

        return {
          factorStamp: factor?.stamp,
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          empresaId: user.empresaId,
          empresaNome: user.empresa.nome,
        } as any;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.factorStamp = (user as any).factorStamp;
        token.role = (user as any).role;
        token.empresaId = (user as any).empresaId;
        token.empresaNome = (user as any).empresaNome;
      }
      // Allows the client to call the `update()` session hook after the
      // profile is edited in "Minha Conta" so the sidebar/name refresh
      // without requiring a full logout/login. The photo itself is NEVER
      // stored here — it lives only in the database and is fetched fresh
      // wherever it's shown (it can be several hundred KB, and this token
      // is serialized into a cookie sent on every request, so putting an
      // image in it breaks with "header too large" errors).
      if (trigger === "update" && session) {
        if (typeof session.name === "string") token.name = session.name;
      }
      return token;
    },
    async session({ session, token }) {
      if (!token.sub || typeof token.empresaId !== "string")
        return { ...session, user: undefined } as any;
      const active = await prisma.user.findFirst({
        where: { id: token.sub, empresaId: token.empresaId },
        select: { role: true },
      });
      if (!active) return { ...session, user: {} } as any;
      const factor = adminFactor(token.sub, active.role);
      if (factor && token.factorStamp !== factor.stamp)
        return { ...session, user: {} } as any;
      token.role = active.role;
      if (session.user) {
        (session.user as any).id = token.sub;
        (session.user as any).name = token.name;
        (session.user as any).role = token.role;
        (session.user as any).empresaId = token.empresaId;
        (session.user as any).empresaNome = token.empresaNome;
      }
      return session;
    },
  },
};
