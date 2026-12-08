import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { clientIpFromHeaders, isRateLimited, RATE_RULES, recordAttempt } from "@/lib/rate-limit";

// Hash de relleno: si el correo no existe se compara igual contra algo, para que
// el tiempo de respuesta no delate qué correos tienen cuenta.
const DUMMY_HASH = "$2b$12$c89bvNJisRmQAY.hzBuj/OizKYd4W.I6gyvkirOMzvVT4L2riNMiG";

/** Mensaje que ve el formulario cuando se rebasa el límite de intentos. */
export const TOO_MANY_ATTEMPTS = "too-many-attempts";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        const email = typeof credentials?.email === "string" ? credentials.email.trim().toLowerCase() : "";
        const password = typeof credentials?.password === "string" ? credentials.password : "";
        if (!email || !password || email.length > 254 || password.length > 200) return null;

        // Límite de intentos FALLIDOS por IP y por correo: frena a quien prueba
        // contraseñas en serie sin estorbarle a quien sí entra.
        const headers = (req?.headers ?? {}) as Record<string, string | string[] | undefined>;
        const ip = clientIpFromHeaders((name) => {
          const value = headers[name];
          return Array.isArray(value) ? value[0] : value;
        });
        const blocked = await Promise.all([
          isRateLimited(RATE_RULES.loginIp, ip),
          isRateLimited(RATE_RULES.loginEmail, email),
        ]);
        if (blocked.some(Boolean)) throw new Error(TOO_MANY_ATTEMPTS);

        const user = await prisma.user.findUnique({ where: { email } });
        const passwordMatch = await bcrypt.compare(password, user?.password ?? DUMMY_HASH);
        if (!user || !passwordMatch) {
          await Promise.all([
            recordAttempt(RATE_RULES.loginIp, ip),
            recordAttempt(RATE_RULES.loginEmail, email),
          ]);
          return null;
        }

        return { id: user.id, email: user.email, name: user.name, studioId: user.studioId };
      },
    }),
  ],
  session: {
    strategy: "jwt",
    maxAge: 8 * 60 * 60,
  },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    // El estudio viaja dentro del token firmado; el navegador no lo puede cambiar.
    async jwt({ token, user }) {
      if (user) token.studioId = user.studioId;
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.studioId = token.studioId;
        session.user.issuedAt = typeof token.iat === "number" ? token.iat : undefined;
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};