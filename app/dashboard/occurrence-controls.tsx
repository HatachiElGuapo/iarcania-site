"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { useBusyGuard } from "./busy-guard";
import { defaultOnResult, maybeShowReminder } from "./safe-action-button";
import type { AgendaEvent, OccurrenceStatus } from "@/lib/agenda/day-events";
import { primaryActionFor, missedActionFor, skippedActionFor, clearActionFor, type RowAction } from "@/lib/plan/primary-action";

type ActionSpec = { action: RowAction; fields: Record<string, string> } | null;

function toFormData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

// Estado optimista de UNA ocurrencia (✓/✗/⏭) — guardado estado local +
// Server Action + revertir si falla, igual que el resto del dashboard.
// Tocar el botón activo vuelve a 'pending'. El toast "Marcada como no
// hecha · Deshacer" solo aparece al ENTRAR a missed/skipped (no al
// salir): Deshacer reusa la misma acción que ya se auto-togglea a
// pendiente al recibir su propio estado otra vez.
export function useOccurrenceControls(ev: AgendaEvent, date: string) {
  const [status, setStatus] = useState<OccurrenceStatus>(ev.status);
  useEffect(() => setStatus(ev.status), [ev.status]);
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  useBusyGuard(pending);

  const liveEv = { ...ev, done: status === "done", status };

  function run(spec: ActionSpec, nextStatus: OccurrenceStatus, undoMessage: string | null, isPrimary = false) {
    if (!spec) return;
    const prev = status;
    setStatus(nextStatus);
    startTransition(async () => {
      try {
        const result = await spec.action(toFormData(spec.fields));
        if (isPrimary) {
          // Mismo camino que SafeActionButton para el toggle ✓: toasts de
          // felicitación/racha/protector y el modal de recordatorio
          // (applyHabitToggle) siguen funcionando igual que antes.
          defaultOnResult(result, toast);
          maybeShowReminder(result, spec.fields);
        }
        if (undoMessage) {
          const undo = clearActionFor(liveEv, date, nextStatus);
          toast.show({
            message: undoMessage,
            tone: nextStatus === "missed" ? "error" : "success",
            undo: undo ? { action: async (fd: FormData) => void (await undo.action(fd)), fields: undo.fields, label: "Deshacer" } : undefined,
          });
        }
        router.refresh();
      } catch (err) {
        setStatus(prev);
        toast.show({ message: err instanceof Error ? err.message : "No se pudo actualizar.", tone: "error" });
      }
    });
  }

  function tapPrimary() {
    const spec = primaryActionFor(liveEv, date);
    run(spec, status === "done" ? "pending" : "done", null, true);
  }
  function tapMissed() {
    const wasMissed = status === "missed";
    run(missedActionFor(liveEv, date, status), wasMissed ? "pending" : "missed", wasMissed ? null : "Marcada como no hecha");
  }
  function tapSkipped() {
    const wasSkipped = status === "skipped";
    run(skippedActionFor(liveEv, date, status), wasSkipped ? "pending" : "skipped", wasSkipped ? null : "Salteada por hoy");
  }

  return {
    status,
    pending,
    tapPrimary,
    tapMissed,
    tapSkipped,
    canMissed: !!missedActionFor(liveEv, date, status),
    canSkipped: !!skippedActionFor(liveEv, date, status),
  };
}

// Botones ✗/⏭ — 44px, mismo patrón visual en escritorio y móvil. No pide
// motivo ni confirmación: un toque alcanza.
export function OccurrenceButtons({
  status,
  canMissed,
  canSkipped,
  onMissed,
  onSkipped,
  disabled,
}: {
  status: OccurrenceStatus;
  canMissed: boolean;
  canSkipped: boolean;
  onMissed: () => void;
  onSkipped: () => void;
  disabled?: boolean;
}) {
  return (
    <>
      {canMissed && (
        <button
          type="button"
          aria-label="No lo hice"
          onClick={onMissed}
          disabled={disabled}
          className={`focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-ui border text-[15px] disabled:opacity-50 ${
            status === "missed" ? "border-danger/40 bg-danger/12 text-danger" : "border-line text-ink-dim"
          }`}
        >
          ✗
        </button>
      )}
      {canSkipped && (
        <button
          type="button"
          aria-label="La salté"
          onClick={onSkipped}
          disabled={disabled}
          className={`focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-ui border text-[15px] disabled:opacity-50 ${
            status === "skipped" ? "border-line-strong bg-surface-2 text-ink" : "border-line text-ink-dim"
          }`}
        >
          ⏭
        </button>
      )}
    </>
  );
}
