"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "./cx";
import { Button } from "./button";

// Mismo cascarón de modal que ConfirmDialog (overlay, Esc, foco inicial),
// pero para editar en vez de confirmar: renderiza un <form action> con los
// campos editables (`children`) en vez de solo botones. Evita duplicar la
// mecánica del modal en cada "Editar" de Dinero (gasto/ingreso, factura,
// pago de factura, deuda, abono de deuda).
export function FormDialog({
  trigger,
  title,
  action,
  hidden,
  children,
  submitLabel = "Guardar",
  className,
}: {
  trigger: ReactNode;
  title: ReactNode;
  action: (formData: FormData) => void | Promise<void>; // Server Action
  hidden?: Record<string, string>;
  children: ReactNode; // campos editables
  submitLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const firstFieldRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const input = firstFieldRef.current?.querySelector<HTMLElement>("input,select,textarea");
    input?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <span className="contents" onClick={() => setOpen(true)}>
        {trigger}
      </span>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className={cx(
              "mt-[10vh] w-full max-w-md overflow-hidden rounded-ui-lg border border-line-strong bg-surface-2",
              className,
            )}
          >
            <form
              action={action}
              onSubmit={() => setOpen(false)}
              className="flex flex-col gap-2.5 px-3.5 py-3"
            >
              <div className="text-[13px] font-medium text-ink">{title}</div>
              {hidden &&
                Object.entries(hidden).map(([k, v]) => (
                  <input key={k} type="hidden" name={k} value={v} />
                ))}
              <div ref={firstFieldRef} className="flex flex-col gap-2">
                {children}
              </div>
              <div className="mt-1 flex items-center gap-2 border-t border-line pt-3">
                <Button type="submit" size="sm">
                  {submitLabel}
                </Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setOpen(false)}>
                  Cancelar
                </Button>
                <span className="ml-auto text-[10.5px] text-ink-dim">Esc = cancelar</span>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
