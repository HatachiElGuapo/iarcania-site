import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import { headers } from "next/headers";
import { SELLER_ROLE, authConfig } from "@/lib/auth.config";
import { clientIp, isStoreHost } from "@/lib/manillas/host";

const TRIES = 10;
const WINDOW_MS = 15 * 60_000;
const tries = new Map<string, number[]>();
/** Freno a quien prueba contraseñas en la dirección pública de la tienda. */
function tooManyTries(ip: string) {
  const now = Date.now();
  if (tries.size > 5000) tries.clear();
  const recent = (tries.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length < TRIES) recent.push(now);
  else return true;
  tries.set(ip, recent);
  return false;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: DrizzleAdapter(db),
  // Credentials requiere sesión JWT — NextAuth no soporta sesión de base de
  // datos combinada con el provider Credentials.
  session: { strategy: "jwt" },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Correo", type: "email" },
        password: { label: "Contraseña", type: "password" },
      },
      async authorize(credentials) {
        const email = credentials?.email as string | undefined;
        const password = credentials?.password as string | undefined;
        if (!email || !password) return null;
        const h = await headers();
        const inStore = isStoreHost(h.get("host"));
        if (inStore && tooManyTries(clientIp(h))) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(eq(users.email, email))
          .limit(1);

        if (!user?.passwordHash) return null;
        // En la dirección de la tienda solo existen las cuentas de vendedor.
        if (inStore && user.role !== SELLER_ROLE) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],
});
