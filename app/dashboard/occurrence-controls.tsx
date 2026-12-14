"use client";

import { useEffect, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { MissedWithNoteDialog } from "./missed-note-dialog";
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
// ocurrencia (✓/✗[/⏭ solo tareas]): se setea ANTES de llamar a la Server
// Action, revertido si falla, igual que el resto del dashboard. El toast
// "Marcada como no hecha/Hoy no · Deshacer" solo se pasa al ENTRAR a
// missed/skipped (nunca al salir) — Deshacer reusa la misma acción que
// ya se auto-togglea a pendiente al recibir su propio estado otra vez.
//
// `confirmPersonName` (opcional, solo /dashboard/persona/[id]): si está
// presente, `run()` no ejecuta de una — abre un ConfirmDialog controlado
// ("¿Seguro que quieres marcar esto en el plan de {nombre}?") y solo al
// confirmar corre el cuerpo real (`doRun`). Sin este parámetro ("Tu día"),
// el comportamiento es idéntico al de siempre.
//
// `opts.requireNote` (por llamada a `run()`, ver tapMissed en
// useOccurrenceControls): abre MissedWithNoteDialog en vez de ConfirmDialog
// — el motivo escrito viaja como campo "note" agregado a `spec.fields`
// antes de correr la action. Tiene prioridad sobre `confirmPersonName` (no
// deberían coincidir en la práctica, pero si pasara, el motivo manda).
function useOccurrenceRunner(initialStatus: OccurrenceStatus, confirmPersonName?: string) {
  const [status, setStatus] = useState<OccurrenceStatus>(initialStatus);
  useEffect(() => setStatus(initialStatus), [initialStatus]);
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  useBusyGuard(pending);
  const [pendingConfirm, setPendingConfirm] = useState<{
    spec: ActionSpec;
    nextStatus: OccurrenceStatus;
    opts: { isPrimary?: boolean; undoMessage?: string | null; undoSpec?: ActionSpec };
  } | null>(null);
  const [pendingNote, setPendingNote] = useState<{
    spec: ActionSpec;
    nextStatus: OccurrenceStatus;
    opts: { isPrimary?: boolean; undoMessage?: string | null; undoSpec?: ActionSpec };
  } | null>(null);

  function doRun(
    spec: ActionSpec,
    nextStatus: OccurrenceStatus,
    opts: { isPrimary?: boolean; undoMessage?: string | null; undoSpec?: ActionSpec } = {},
    extraFields?: Record<string, string>,
  ) {
    if (!spec) return;
    const prev = status;
    setStatus(nextStatus);
    startTransition(async () => {
      try {
        const result = await spec.action(toFormData(extraFields ? { ...spec.fields, ...extraFields } : spec.fields));
        setPendingNote(null);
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

  function run(
    spec: ActionSpec,
    nextStatus: OccurrenceStatus,
    opts: { isPrimary?: boolean; undoMessage?: string | null; undoSpec?: ActionSpec; requireNote?: boolean } = {},
  ) {
    if (!spec) return;
    if (opts.requireNote) {
      setPendingNote({ spec, nextStatus, opts });
      return;
    }
    if (confirmPersonName) {
      setPendingConfirm({ spec, nextStatus, opts });
      return;
    }
    doRun(spec, nextStatus, opts);
  }

  const noteDialog: ReactNode = (
    <MissedWithNoteDialog
      open={!!pendingNote}
      onOpenChange={(v) => {
        if (!v) setPendingNote(null);
      }}
      pending={pending}
      onConfirm={(note) => {
        const p = pendingNote;
        if (p) doRun(p.spec, p.nextStatus, p.opts, { note });
      }}
    />
  );

  const confirmDialog: ReactNode = confirmPersonName ? (
    <ConfirmDialog
      open={!!pendingConfirm}
      onOpenChange={(v) => {
        if (!v) setPendingConfirm(null);
      }}
      title={`¿Seguro que quieres marcar esto en el plan de ${confirmPersonName}?`}
      confirmLabel="Confirmar"
      cancelLabel="Cancelar"
      tone="neutral"
      action={() => {
        const p = pendingConfirm;
        setPendingConfirm(null);
        if (p) doRun(p.spec, p.nextStatus, p.opts);
      }}
    />
  ) : null;

  return { status, pending, run, confirmDialog: (
    <>
      {noteDialog}
      {confirmDialog}
    </>
  ) };
}

// Para una fila de AgendaEvent — "Tu día" (DayEventRow/MobileDayRow).
// Soporta habito/tarea/bloque de Plan, cada uno con sus propias reglas
// (ver lib/plan/primary-action.ts): hábitos y bloques de Plan solo
// tienen ✓/✗ (el ❄️ gratis y los protectores cubren los días malos);
// "Hoy no" (⏭) es exclusivo de tareas. citas/notas no tienen ninguno.
export function useOccurrenceControls(ev: AgendaEvent, date: string, confirmPersonName?: string) {
  const { status, pending, run, confirmDialog } = useOccurrenceRunner(ev.status, confirmPersonName);
  const liveEv = { ...ev, done: status === "done", status };

  function tapPrimary() {
    run(primaryActionFor(liveEv, date), status === "done" ? "pending" : "done", { isPrimary: true });
  }
  function tapMissed() {
    const wasMissed = status === "missed";
    run(missedActionFor(liveEv, date, status), wasMissed ? "pending" : "missed", {
      undoMessage: wasMissed ? null : "Marcada como no hecha",
      undoSpec: wasMissed ? undefined : clearActionFor(liveEv, date, "missed"),
      requireNote: !wasMissed && !!ev.pideMotivo,
    });
  }
  function tapSkipped() {
    const wasSkipped = status === "skipped";
    run(skippedActionFor(liveEv, date), wasSkipped ? "pending" : "skipped", {
      undoMessage: wasSkipped ? null : "Hoy no",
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
    canSkipped: !!skippedActionFor(liveEv, date),
    confirmDialog,
  };
}

// Para un hábito por su activityId directo — habits-card.tsx, vicios,
// /dashboard/habitos y los nodos del árbol de sub-hábitos
// (HabitTreeDnd/MobileSubHabits). Mismas Server Actions que "Tu día"
// (toggleLogToday/markHabitOccurrence) y el mismo toast — un hábito
// marcado acá se ve igual al recargar en cualquiera de los otros
// lugares, porque todos leen la misma fila de activity_logs. Solo ✓/✗ —
// ningún hábito (ni vicio) tiene "Hoy no", eso es exclusivo de tareas.
export function useHabitOccurrenceControls(
  activityId: string,
  date: string,
  initialStatus: OccurrenceStatus,
  confirmPersonName?: string,
) {
  const { status, pending, run, confirmDialog } = useOccurrenceRunner(initialStatus, confirmPersonName);

  function tapPrimary() {
    run({ action: toggleLogToday, fields: { activityId, date } }, status === "done" ? "pending" : "done", {
      isPrimary: true,
    });
  }
  function tapMissed() {
    const wasMissed = status === "missed";
    const spec: ActionSpec = { action: markHabitOccurrence, fields: { activityId, date, status: "missed" } };
    run(spec, wasMissed ? "pending" : "missed", {
      undoMessage: wasMissed ? null : "Marcada como no hecha",
      undoSpec: wasMissed ? undefined : spec,
    });
  }

  return { status, pending, tapPrimary, tapMissed, canMissed: true, confirmDialog };
}

// Botones ✗[/⏭] — 44px, mismo patrón visual en escritorio y móvil. El
// propio botón nunca pide motivo ni confirmación directamente — eso lo
// decide `onMissed` (tapMissed de arriba, vía `run`/`requireNote`), que
// puede abrir MissedWithNoteDialog antes de ejecutar nada. `canSkipped`/
// `onSkipped` son opcionales porque la mayoría de los llamadores (hábitos,
// vicios, bloques de Plan) nunca tienen ⏭ — solo "Tu día" lo pasa, para
// tareas.
export function OccurrenceButtons({
  status,
  canMissed,
  canSkipped = false,
  onMissed,
  onSkipped,
  disabled,
}: {
  status: OccurrenceStatus;
  canMissed: boolean;
  canSkipped?: boolean;
  onMissed: () => void;
  onSkipped?: () => void;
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
      {canSkipped && onSkipped && (
        <button
          type="button"
          aria-label="Hoy no"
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
