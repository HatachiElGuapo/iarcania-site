import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  // Las rutas /api solo se filtran para las cuentas de vendedor (ver authorized).
  matcher: ["/dashboard/:path*", "/api/scripts/:path*", "/api/scan-receipt", "/api/plan/:path*"],
};
