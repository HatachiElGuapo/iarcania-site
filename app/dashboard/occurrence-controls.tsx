"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { useBusyGuard } from "./busy-guard";
import { defaultOnResult, maybeShowReminder } from "./safe-action-button";
import { toggleLogToday, markHabitOccurrence } from "./habitos/actions";
import type { AgendaEvent, OccurrenceStatus } from "@/lib/agenda/day-events";
import { primaryActionFor, missedActionFor, skippedActionFor, clearActionFor, type RowAction } from "@/lib/plan/primary-action";

type ActionSpec = { action: RowAction; fields: Record<string, string> } | null;

function toFormData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

// Núcleo compartido por los dos hooks de abajo — estado optimista de UNA
// ocurrencia (✓/✗/⏭): se setea ANTES de llamar a la Server Action,
// revertido si falla, igual que el resto del dashboard. El toast
// "Marcada como no hecha/Salteada por hoy · Deshacer" solo se pasa al
// ENTRAR a missed/skipped (nunca al salir) — Deshacer reusa la misma
// acción que ya se auto-togglea a pendiente al recibir su propio estado
// otra vez.
function useOccurrenceRunner(initialStatus: OccurrenceStatus) {
  const [status, setStatus] = useState<OccurrenceStatus>(initialStatus);
  useEffect(() => setStatus(initialStatus), [initialStatus]);
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  useBusyGuard(pending);

  function run(
    spec: ActionSpec,
    nextStatus: OccurrenceStatus,
    opts: { isPrimary?: boolean; undoMessage?: string | null; undoSpec?: ActionSpec } = {},
  ) {
    if (!spec) return;
    const prev = status;
    setStatus(nextStatus);
    startTransition(async () => {
      try {
        const result = await spec.action(toFormData(spec.fields));
        if (opts.isPrimary) {
          // Mismo camino que SafeActionButton para el toggle ✓: toasts de
          // felicitación/racha/protector y el modal de recordatorio
          // (applyHabitToggle) siguen funcionando igual que antes.
          defaultOnResult(result, toast);
          maybeShowReminder(result, spec.fields);
        }
        if (opts.undoMessage) {
          toast.show({
            message: opts.undoMessage,
            tone: nextStatus === "missed" ? "error" : "success",
            undo: opts.undoSpec
              ? {
                  action: async (fd: FormData) => void (await opts.undoSpec!.action(fd)),
                  fields: opts.undoSpec.fields,
                  label: "Deshacer",
                }
              : undefined,
          });
        }
        router.refresh();
      } catch (err) {
        setStatus(prev);
        toast.show({ message: err instanceof Error ? err.message : "No se pudo actualizar.", tone: "error" });
      }
    });
  }

  return { status, pending, run };
}

// Para una fila de AgendaEvent — "Tu día" (DayEventRow/MobileDayRow).
// Soporta habito/tarea/bloque de Plan, cada uno con sus propias reglas
// (ver lib/plan/primary-action.ts: tareas no tienen "missed", citas/notas
// no tienen ninguno de los dos).
export function useOccurrenceControls(ev: AgendaEvent, date: string) {
  const { status, pending, run } = useOccurrenceRunner(ev.status);
  const liveEv = { ...ev, done: status === "done", status };

  function tapPrimary() {
    run(primaryActionFor(liveEv, date), status === "done" ? "pending" : "done", { isPrimary: true });
  }
  function tapMissed() {
    const wasMissed = status === "missed";
    run(missedActionFor(liveEv, date, status), wasMissed ? "pending" : "missed", {
      undoMessage: wasMissed ? null : "Marcada como no hecha",
      undoSpec: wasMissed ? undefined : clearActionFor(liveEv, date, "missed"),
    });
  }
  function tapSkipped() {
    const wasSkipped = status === "skipped";
    run(skippedActionFor(liveEv, date, status), wasSkipped ? "pending" : "skipped", {
      undoMessage: wasSkipped ? null : "Salteada por hoy",
      undoSpec: wasSkipped ? undefined : clearActionFor(liveEv, date, "skipped"),
    });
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

// Para un hábito por su activityId directo — habits-card.tsx,
// /dashboard/habitos y los nodos del árbol de sub-hábitos
// (HabitTreeDnd/MobileSubHabits). Mismas Server Actions que "Tu día"
// (toggleLogToday/markHabitOccurrence) y el mismo toast — un hábito
// marcado acá se ve igual al recargar en cualquiera de los otros
// lugares, porque todos leen la misma fila de activity_logs.
// `allowSkip=false` para vicios (solo ✓/✗, sin ⏭).
export function useHabitOccurrenceControls(
  activityId: string,
  date: string,
  initialStatus: OccurrenceStatus,
  opts: { allowSkip?: boolean } = {},
) {
  const allowSkip = opts.allowSkip ?? true;
  const { status, pending, run } = useOccurrenceRunner(initialStatus);

  function markSpec(st: "missed" | "skipped"): ActionSpec {
    return { action: markHabitOccurrence, fields: { activityId, date, status: st } };
  }

  function tapPrimary() {
    run({ action: toggleLogToday, fields: { activityId, date } }, status === "done" ? "pending" : "done", {
      isPrimary: true,
    });
  }
  function tapMissed() {
    const wasMissed = status === "missed";
    run(markSpec("missed"), wasMissed ? "pending" : "missed", {
      undoMessage: wasMissed ? null : "Marcada como no hecha",
      undoSpec: wasMissed ? undefined : markSpec("missed"),
    });
  }
  function tapSkipped() {
    if (!allowSkip) return;
    const wasSkipped = status === "skipped";
    run(markSpec("skipped"), wasSkipped ? "pending" : "skipped", {
      undoMessage: wasSkipped ? null : "Salteada por hoy",
      undoSpec: wasSkipped ? undefined : markSpec("skipped"),
    });
  }

  return { status, pending, tapPrimary, tapMissed, tapSkipped, canMissed: true, canSkipped: allowSkip };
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
            status === "skipped" ? "border-line-strong bg-surface-2 text-ink-dim" : "border-line text-ink-dim"
          }`}
        >
          {/* U+FE0E (variation selector texto) — sin esto el emoji ⏭
              renderiza en color (naranja) en vez del glifo monocromo que
              puede teñirse con `text-*`, igual que el resto de "⏭︎" del
              proyecto (defer-button.tsx, extras-section.tsx,
              actions-card.tsx). */}
          {"⏭︎"}
        </button>
      )}
    </>
  );
}
