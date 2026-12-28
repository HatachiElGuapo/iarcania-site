"use client";

import { useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import type { ActionResult } from "./actions";

// <form> que llama una Server Action y avisa el resultado con un toast. Si
// faltan cuentas, deja el aviso a la vista con la salida "Empezar igual".
export function ActionForm({
  action,
  hidden,
  className,
  children,
  submitLabel,
  variant = "secondary",
}: {
  action: (fd: FormData) => Promise<ActionResult>;
  hidden?: Record<string, string>;
  className?: string;
  children?: ReactNode;
  submitLabel: string;
  variant?: "primary" | "secondary";
}) {
  const [pending, start] = useTransition();
  const [short, setShort] = useState<string | null>(null);
  const { show } = useToast();

  function run(fd: FormData) {
    start(async () => {
      try {
        const r = await action(fd);
        setShort(!r.ok && r.short ? r.error : null);
        if (r.ok) {
          if (r.message) show({ message: r.message });
        } else if (!r.short) {
          show({ message: r.error, tone: "error" });
        }
      } catch {
        show({ message: "No se pudo guardar. Inténtalo de nuevo.", tone: "error" });
      }
    });
  }

  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        run(new FormData(e.currentTarget));
      }}
    >
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <Button type="submit" size="sm" variant={variant} disabled={pending}>{submitLabel}</Button>
      {short && (
        <div className="mt-2 basis-full text-meta text-danger" role="alert">
          {short}{" "}
          <button
            type="button"
            disabled={pending}
            className="focus-ring rounded-ui-sm text-ink underline"
            onClick={(e) => {
              const fd = new FormData(e.currentTarget.form!);
              fd.set("force", "1");
              run(fd);
            }}
          >
            Empezar igual
          </button>
        </div>
      )}
    </form>
  );
}
