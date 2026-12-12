"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "./cx";

// 5b — Confirmación destructiva. El botón peligroso NUNCA es sólido: borde y
// fondo al 10%. La acción segura ("Conservar") queda a la derecha y recibe
// el foco inicial. Esc = conservar.
//
// `altAction` (opcional) agrega un tercer camino en el medio — una salida no
// destructiva, p. ej. "Marcar inactivo" en vez de borrar. Es su propio
// <form action>; al usarlo se cierra el diálogo.
//
// `open`/`onOpenChange` (opcionales) habilitan modo controlado: el llamador
// decide cuándo se abre, sin pasar por el click de `trigger` (que en ese
// caso puede omitirse) — usado por occurrence-controls.tsx/SafeActionButton
// para confirmar antes de ejecutar una acción que ya se disparó por otro
// camino (un botón ✓/✗ que no es, en sí, el trigger del diálogo).
// `tone` ("danger" default, como siempre) cambia el estilo del botón de
// confirmar: "neutral" para confirmaciones que no son destructivas (ver
// /dashboard/persona/[id], "¿Seguro que quieres marcar esto…").
export function ConfirmDialog({
  trigger,
  open: openProp,
  onOpenChange,
  title,
  body,
  confirmLabel = "Eliminar",
  cancelLabel = "Conservar",
  tone = "danger",
  action,
  hidden,
  altAction,
  altLabel,
  altHidden,
  className,
}: {
  trigger?: ReactNode; // JSX del disparador — opcional en modo controlado
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "neutral";
  action: (formData: FormData) => void | Promise<void>; // Server Action
  hidden?: Record<string, string>;
  altAction?: (formData: FormData) => void | Promise<void>; // Server Action no destructiva
  altLabel?: string;
  altHidden?: Record<string, string>;
  className?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = openProp ?? internalOpen;
  const setOpen = useCallback(
    (v: boolean) => {
      onOpenChange?.(v);
      if (openProp === undefined) setInternalOpen(v);
    },
    [onOpenChange, openProp],
  );
  const keepRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    keepRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  return (
    <>
      {trigger && (
        <span className="contents" onClick={() => setOpen(true)}>
          {trigger}
        </span>
      )}
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            className={cx(
              "mt-[10vh] w-full max-w-sm overflow-hidden rounded-ui-lg border border-line-strong bg-surface-2",
              className,
            )}
          >
            <div className="px-3.5 py-3">
              <div className="text-[13px] font-medium text-ink">{title}</div>
              {body && <p className="mt-1.5 text-meta leading-snug text-ink-muted">{body}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-3.5 py-3">
              <form action={action}>
                {hidden &&
                  Object.entries(hidden).map(([k, v]) => (
                    <input key={k} type="hidden" name={k} value={v} />
                  ))}
                <button
                  type="submit"
                  className={cx(
                    "focus-ring rounded-ui border px-3 py-1.5 text-meta font-medium transition-colors duration-120",
                    tone === "neutral"
                      ? "border-accent/40 bg-accent-soft text-ink hover:border-accent/60"
                      : "border-danger/30 bg-danger/10 text-danger hover:border-danger/50",
                  )}
                >
                  {confirmLabel}
                </button>
              </form>
              {altAction && (
                <form action={altAction} onSubmit={() => setOpen(false)}>
                  {altHidden &&
                    Object.entries(altHidden).map(([k, v]) => (
                      <input key={k} type="hidden" name={k} value={v} />
                    ))}
                  <button
                    type="submit"
                    className="focus-ring rounded-ui border border-line bg-surface-2 px-3 py-1.5 text-meta text-ink-muted transition-colors duration-120 hover:border-line-strong hover:text-ink"
                  >
                    {altLabel ?? "Marcar inactivo"}
                  </button>
                </form>
              )}
              <button
                ref={keepRef}
                type="button"
                onClick={() => setOpen(false)}
                className="focus-ring rounded-ui border border-line px-3 py-1.5 text-meta text-ink-muted"
              >
                {cancelLabel}
              </button>
              <span className="ml-auto text-[10.5px] text-ink-dim">Esc = {cancelLabel.toLowerCase()}</span>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
