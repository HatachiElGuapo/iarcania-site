"use client";

import { useEffect, useRef, useState } from "react";

// Diálogo compartido para bloques con plan_blocks.pide_motivo = true: al
// marcar ✗ pide un motivo obligatorio (mín. 3 caracteres) antes de guardar
// — Cancelar no marca nada. Usado tanto por SafeActionButton
// (PlanMissedButton, "Plan · sin marcar") como por useOccurrenceRunner
// ("Tu día", escritorio y MobileHoy) — mismo look que ConfirmDialog pero
// con textarea en vez de solo texto.
export function MissedWithNoteDialog({
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (note: string) => void;
  pending?: boolean;
}) {
  const [note, setNote] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) setNote("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    textareaRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onOpenChange(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  if (!open) return null;
  const canSave = note.trim().length >= 3;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onOpenChange(false);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        className="mt-[10vh] w-full max-w-sm overflow-hidden rounded-ui-lg border border-line-strong bg-surface-2"
      >
        <div className="px-3.5 py-3">
          <div className="text-[13px] font-medium text-ink">¿Por qué no lo hiciste?</div>
          <textarea
            ref={textareaRef}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Mínimo 3 caracteres…"
            rows={3}
            className="focus-ring mt-2 w-full rounded-ui border border-line bg-canvas px-3 py-2 text-[15px] text-ink placeholder:text-ink-dim"
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line bg-surface px-3.5 py-3">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="focus-ring rounded-ui border border-line px-3 py-1.5 text-meta text-ink-muted"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canSave || pending}
            onClick={() => onConfirm(note.trim())}
            className="focus-ring rounded-ui border border-accent/40 bg-accent-soft px-3 py-1.5 text-meta font-medium text-ink disabled:opacity-50"
          >
            Guardar
          </button>
        </div>
      </div>
    </div>
  );
}
