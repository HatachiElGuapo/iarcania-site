import type { Session } from "next-auth";
import { SELLER_ROLE } from "../auth.config";

/** Sesión abierta en la dirección pública de la librería: no trae `user` (ver auth.config.ts). */
export const isLibrarian = (session: Session | null) => !!session?.bookstoreUserId;

/** Quién puede manejar la librería con esta sesión, venga de su dirección pública o del panel. */
export function bookstoreUserId(session: Session | null): string | null {
  if (session?.bookstoreUserId) return session.bookstoreUserId;
  return session?.user?.id && session.user.role !== SELLER_ROLE ? session.user.id : null;
}
