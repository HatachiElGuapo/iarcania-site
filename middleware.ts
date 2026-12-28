import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { SELLER_ROLE, authConfig } from "@/lib/auth.config";
import { STORE_HOST, isStoreHost, storeAccess } from "@/lib/manillas/host";

const panel = NextAuth(authConfig).auth as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response>;

// Dirección pública de la tienda: lista cerrada de rutas (storeAccess). Sin
// `authorized`, que es la regla del panel.
const store = NextAuth({ ...authConfig, callbacks: { ...authConfig.callbacks, authorized: undefined } }).auth((req) => {
  const access = storeAccess(req.nextUrl.pathname, req.auth?.user?.role === SELLER_ROLE);
  if (access === "ok") return NextResponse.next();
  if (access === "no") return new NextResponse("No encontrado", { status: 404 });
  // req.nextUrl trae el origen de NEXTAUTH_URL (el panel), no el de la tienda.
  return NextResponse.redirect(`https://${STORE_HOST}${access.redirect}`);
}) as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response>;

// Las rutas /api solo se filtran para las cuentas de vendedor (ver authorized).
const PANEL_PATHS = /^\/(dashboard|api\/scripts|api\/plan)(\/|$)|^\/api\/scan-receipt$/;

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  if (isStoreHost(req.headers.get("host"))) return store(req, ev);
  return PANEL_PATHS.test(req.nextUrl.pathname) ? panel(req, ev) : NextResponse.next();
}

export const config = { matcher: ["/((?!_next/).*)"] };
