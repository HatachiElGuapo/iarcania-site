import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { authConfig } from "@/lib/auth.config";
import { BOOKS_HOST, BOOKS_LOGIN, booksAccess, isBooksHost } from "@/lib/libreria/host";
import { isLibrarian } from "@/lib/libreria/session";
import { STORE_HOST, isStoreHost, storeAccess } from "@/lib/manillas/host";
import { opensPublicWorkshop } from "@/lib/manillas/session";

const panel = NextAuth(authConfig).auth as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response>;

// Dirección pública de la tienda: lista cerrada de rutas (storeAccess). Sin
// `authorized`, que es la regla del panel.
const store = NextAuth({ ...authConfig, callbacks: { ...authConfig.callbacks, authorized: undefined } }).auth((req) => {
  const access = storeAccess(req.nextUrl.pathname, opensPublicWorkshop(req.auth));
  if (access === "ok") return NextResponse.next();
  if (access === "no") return new NextResponse("No encontrado", { status: 404 });
  // req.nextUrl trae el origen de NEXTAUTH_URL (el panel), no el de la tienda.
  return NextResponse.redirect(`https://${STORE_HOST}${access.redirect}`);
}) as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response>;

// El panel de la librería en su dirección pública: solo con la sesión que se abre ahí.
const books = NextAuth({ ...authConfig, callbacks: { ...authConfig.callbacks, authorized: undefined } }).auth((req) =>
  isLibrarian(req.auth) ? NextResponse.next() : NextResponse.redirect(`https://${BOOKS_HOST}${BOOKS_LOGIN}`, 303),
) as unknown as (req: NextRequest, ev: NextFetchEvent) => Promise<Response>;

// Las rutas /api solo se filtran para las cuentas de vendedor (ver authorized).
const PANEL_PATHS = /^\/(dashboard|api\/scripts|api\/plan)(\/|$)|^\/api\/scan-receipt$/;

export default function middleware(req: NextRequest, ev: NextFetchEvent) {
  if (isBooksHost(req.headers.get("host"))) {
    const access = booksAccess(req.method, req.nextUrl.pathname);
    if (access === "ok") return NextResponse.next();
    if (access === "no") return new NextResponse("No encontrado", { status: 404 });
    if (access === "panel") return books(req, ev);
    if ("redirect" in access) return NextResponse.redirect(`https://${BOOKS_HOST}${access.redirect}`);
    return NextResponse.rewrite(new URL(access.rewrite + req.nextUrl.search, req.url));
  }
  if (isStoreHost(req.headers.get("host"))) return store(req, ev);
  return PANEL_PATHS.test(req.nextUrl.pathname) ? panel(req, ev) : NextResponse.next();
}

export const config = { matcher: ["/((?!_next/).*)"] };
