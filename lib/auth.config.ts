import type { NextAuthConfig } from "next-auth";

// Config apta para Edge Runtime — sin adapter ni providers que toquen la DB
// (postgres/drizzle usan módulos de Node como fs/os/stream, no soportados en
// Edge). middleware.ts usa SOLO este archivo. lib/auth.ts la extiende con el
// adapter de Drizzle y el provider Credentials para el resto de la app
// (route handlers y Server Components, que sí corren en Node.js runtime).
/** Rol de quien entra por invitación a vender en /manillas. */
export const SELLER_ROLE = "vendedor";

export const authConfig = {
  // Auth.js v5 rechaza el host por defecto ("UntrustedHost") fuera de
  // plataformas que lo marcan solas (Vercel) — necesario en cualquier
  // despliegue propio (Docker, detrás de IP/dominio propio).
  trustHost: true,
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      const isLoggedIn = !!auth?.user;
      const isOnDashboard = nextUrl.pathname.startsWith("/dashboard");
      // Quien solo vende en la tienda no entra al resto de la app.
      if (auth?.user?.role === SELLER_ROLE) {
        if (nextUrl.pathname.startsWith("/api/")) return false;
        if (isOnDashboard && !/^\/dashboard\/manillas(\/|$)/.test(nextUrl.pathname)) {
          return Response.redirect(new URL("/dashboard/manillas", nextUrl));
        }
      }
      if (isOnDashboard) return isLoggedIn;
      return true;
    },
    // Aquí y no en lib/auth.ts: el middleware también necesita el rol.
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as string | undefined;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
