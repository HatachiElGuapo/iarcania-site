"use client";

import { useState, useTransition } from "react";
import { Button, Input } from "@/components/ui";
import { publicOrigin } from "@/lib/manillas/host";
import { resetSellerPassword } from "./actions";

/** Para quien olvidó su contraseña: crea un enlace de un solo uso, que se manda por WhatsApp. */
export function NuevaClave({ sellerId, name }: { sellerId: string; name: string }) {
  const [pending, start] = useTransition();
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const text = link && `Hola, ${name}. Con este enlace pones una contraseña nueva para tu taller:\n${link}`;
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setLink(null);
            try {
              const r = await resetSellerPassword(sellerId);
              setError(r.ok ? null : r.error);
              if (r.ok) setLink(publicOrigin(location.host) + r.path);
            } catch {
              setError("No se pudo crear el enlace. Inténtalo de nuevo.");
            }
          })
        }
      >
        Nueva contraseña
      </Button>
      {error && <p className="basis-full text-meta text-danger" role="alert">{error}</p>}
      {link && text && (
        <div className="order-last grid basis-full gap-2 pb-2">
          <Input readOnly value={link} aria-label={`Enlace para ${name}`} onFocus={(e) => e.currentTarget.select()} className="w-full" />
          <a
            href={`https://wa.me/?text=${encodeURIComponent(text)}`}
            target="_blank"
            rel="noopener"
            className="focus-ring justify-self-start rounded-ui-sm py-1 text-body text-accent-text hover:underline"
          >
            Mandar por WhatsApp
          </a>
          <p className="text-meta text-ink-muted">
            Mándaselo solo a {name}: quien lo abra puede cambiar la contraseña. Sirve una vez y vence en 24 horas.
          </p>
        </div>
      )}
    </>
  );
}
