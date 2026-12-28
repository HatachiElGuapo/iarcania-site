"use client";

import { signOut } from "next-auth/react";

// Shell del dashboard (4c): texto plano, sin borde ni fondo; a rojo (danger)
// al hover.
export function LogoutButton() {
  return (
    <button
      // Sin el redirect de NextAuth: usa NEXTAUTH_URL y sacaría al vendedor de la dirección de la tienda.
      onClick={() => signOut({ redirect: false }).finally(() => { location.href = "/login"; })}
      className="text-[11px] text-ink-muted transition-colors duration-120 hover:text-danger"
    >
      Cerrar sesión
    </button>
  );
}
