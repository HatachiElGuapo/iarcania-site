"use client";

import { useState } from "react";
import { cx } from "./cx";

// Botón "Copiar" genérico — solo copia `value` al portapapeles, sin tocar
// nada en el servidor. Usado por las tarjetas de "Comandos de despliegue"
// en /dashboard/recursos (ver deploy-commands.ts): el comando se pega y se
// corre a mano en la terminal del usuario, esto no ejecuta nada.
export function CopyButton({ value, className }: { value: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  async function handleClick() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Portapapeles no disponible (ej. sin HTTPS/permiso) — sin feedback,
      // nada más que hacer acá.
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cx(
        "focus-ring shrink-0 rounded-ui border px-2.5 py-1 text-meta transition-colors duration-120",
        copied ? "border-success/40 bg-success/12 text-success" : "border-line text-ink-muted hover:text-ink",
        className,
      )}
    >
      {copied ? "Copiado ✓" : "Copiar"}
    </button>
  );
}
