import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { eq, sql } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import { headers } from "next/headers";
import { LIBRARIAN_ROLE, SELLER_ROLE, STORE_OWNER_ROLE, authConfig } from "@/lib/auth.config";
import { isBooksHost } from "@/lib/libreria/host";
import { getBookstore } from "@/lib/libreria/shop";
import { clientIp, isStoreHost } from "@/lib/manillas/host";
import { getSellerShop } from "@/lib/manillas/shop";

const TRIES = 10;
const WINDOW_MS = 15 * 60_000;
const tries = new Map<string, number[]>();
/** Freno a quien prueba contraseñas en las direcciones públicas. */
function tooManyTries(key: string, max = TRIES) {
  const now = Date.now();
  if (tries.size > 5000) tries.clear();
  const recent = (tries.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length < max) recent.push(now);
  else return true;
  tries.set(key, recent);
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
        const inBooks = isBooksHost(h.get("host"));
        const isPublic = inStore || inBooks;
        if (isPublic && tooManyTries(clientIp(h))) return null;
        // Aquí se usa la contraseña del panel: también se limita por correo, por si prueban desde muchas IP.
        if (isPublic && tooManyTries(`correo:${email.toLowerCase()}`, 3 * TRIES)) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(isPublic ? eq(sql`lower(${users.email})`, email.trim().toLowerCase()) : eq(users.email, email))
          .limit(1);

        if (!user?.passwordHash) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        if (inBooks) {
          const shop = user.role === SELLER_ROLE ? null : await getBookstore();
          if (user.role === SELLER_ROLE || (shop && shop.userId !== user.id)) return null;
          return { id: user.id, role: LIBRARIAN_ROLE };
        }
        // Una cuenta del panel, en la tienda, solo abre su taller; si no vende ahí, no entra.
        if (inStore && user.role !== SELLER_ROLE) {
          return (await getSellerShop(user.id)) ? { id: user.id, role: STORE_OWNER_ROLE } : null;
        }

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
