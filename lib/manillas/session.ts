import type { Session } from "next-auth";
import { SELLER_ROLE } from "../auth.config";

/** Sesión que alguien del panel abre en la dirección pública de la tienda: no trae `user` (ver auth.config.ts). */
export const isStoreOwner = (session: Session | null) => !!session?.braceletUserId;

/** De quién es el taller con esta sesión, venga de la dirección pública o del panel. */
export const workshopUserId = (session: Session | null): string | null =>
  session?.braceletUserId ?? session?.user?.id ?? null;

/** Las únicas sesiones que abren el taller en la dirección pública. */
export const opensPublicWorkshop = (session: Session | null) =>
  isStoreOwner(session) || session?.user?.role === SELLER_ROLE;
