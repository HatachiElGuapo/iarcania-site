"use client";

import { useState, useTransition } from "react";
import { Button, Input } from "@/components/ui";
import { STORE_HOST } from "@/lib/manillas/host";
import { inviteSeller } from "./actions";

/** El panel está detrás de Cloudflare Access: en línea, la invitación va por la dirección de la tienda. */
const origin = () => (location.hostname.endsWith(".iarcania.com") ? `https://${STORE_HOST}` : location.origin);

/** Genera el enlace para que otra persona venda en la tienda con su propia cuenta. */
export function Invitar() {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  return (
    <div className="grid gap-2 p-3.5">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("name"));
          start(async () => {
            setCopied(false);
            setLink(null);
            try {
              const r = await inviteSeller(name);
              setError(r.ok ? null : r.error);
              if (r.ok) setLink(origin() + r.path);
            } catch {
              setError("No se pudo crear la invitación. Inténtalo de nuevo.");
            }
          });
        }}
      >
        <Input name="name" placeholder="Nombre de la persona" aria-label="Nombre de la persona" maxLength={40} required className="min-w-0 flex-1" />
        <Button type="submit" size="sm" variant="secondary" disabled={pending}>Invitar</Button>
      </form>
      {error && <p className="text-meta text-danger" role="alert">{error}</p>}
      {link && (
        <>
          <Input readOnly value={link} aria-label="Enlace de invitación" onFocus={(e) => e.currentTarget.select()} className="w-full" />
          <Button size="sm" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopied(true), () => {})}>
            {copied ? "Copiado" : "Copiar enlace"}
          </Button>
          <p className="text-meta text-ink-muted">Mándaselo solo a esa persona. Sirve una vez y vence en 7 días.</p>
        </>
      )}
      <p className="text-meta text-ink-muted">Cada quien ve solo sus diseños, sus pedidos y sus ganancias.</p>
    </div>
  );
}
