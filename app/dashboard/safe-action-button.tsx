"use client";

import { type ReactNode, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast, type ToastInput } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useBusyGuard } from "./busy-guard";
import { showReminder } from "./reminder-bus";
import { MissedWithNoteDialog } from "./missed-note-dialog";
import {
  pickBlockPraise,
  streakMilestoneCrossed,
  pickStreakMilestoneMessage,
  pickProtectorGainedMessage,
} from "@/lib/plan/praise";

// Recordatorio al completar un hábito (applyHabitToggle) — se revisa SIEMPRE,
// pase o no `onResult` propio: ese prop reemplaza el toast de felicitación,
// pero el recordatorio es un efecto global que no depende de qué pantalla
// hizo el toggle (árbol, tarjetas, móvil). `fields.date` ya viaja en TODO
// toggleLogToday/adjustCounter, así que siempre está disponible acá.
export function maybeShowReminder(result: unknown, fields: Record<string, string>) {
  if (!result || typeof result !== "object" || !("reminder" in result)) return;
  const r = result as { reminder: { targetActivityId: string; text: string } | null };
  if (r.reminder && fields.date) {
    showReminder({ targetActivityId: r.reminder.targetActivityId, text: r.reminder.text, date: fields.date });
  }
}

// Si quien llama no pasa `onResult`, el resultado se interpreta solo por su
// forma — así un uso genérico desde un Server Component (sin closures, que
// no pueden cruzar a un Client Component) también obtiene su toast de
// felicitación/racha, igual que los wrappers dedicados (PlanCheckButton,
// etc.) que sí lo calculan explícito.
// Tras un deploy, el bundle viejo en el navegador referencia Server
// Actions que el server nuevo ya no conoce — Next.js lo reporta como este
// mensaje. No es un error de negocio: recargar trae el bundle nuevo.
function isStaleServerActionError(err: unknown): boolean {
  return err instanceof Error && /Failed to find Server Action/i.test(err.message);
}

export function defaultOnResult(result: unknown, toast: { show: (t: ToastInput) => void }) {
  if (!result || typeof result !== "object") return;
  if ("toastMessage" in result) {
    const r = result as { done: boolean; toastMessage: string | null };
    if (r.toastMessage) toast.show({ message: r.toastMessage, tone: "success" });
    return;
  }
  if ("isMinimum" in result) {
    const r = result as {
      done: boolean;
      isMinimum: boolean;
      allMinimumsDone: boolean;
      streakBefore: number;
      streakAfter: number;
      protectorsBefore: number;
      protectorsAfter: number;
    };
    if (!r.done) return;
    const milestone = streakMilestoneCrossed(r.streakBefore, r.streakAfter);
    if (milestone) {
      toast.show({ message: pickStreakMilestoneMessage(milestone), tone: "success" });
    } else if (r.protectorsAfter > r.protectorsBefore) {
      toast.show({ message: pickProtectorGainedMessage(), tone: "success" });
    } else {
      toast.show({ message: pickBlockPraise(r), tone: "success" });
    }
  }
}

// Reemplaza un <form action={serverAction}> plano cuando esa Server Action
// puede lanzar en casos que no son "bug" (ej. un dato desalineado, un
// bloque que ya no aplica) — sin esto, un throw sin atrapar tumba todo el
// árbol de la ruta (pantalla de error) en vez de avisar y seguir. Éxito:
// refresca la página y, si se pasó `onResult`, entrega lo que devolvió la
// action (ej. para decidir un toast de felicitación); si no, usa
// `defaultOnResult`. Error: toast rojo con el mensaje, sin romper nada más.
//
// `confirm` (opcional, solo /dashboard/persona/[id]): si está presente, el
// click abre un ConfirmDialog con ese título en vez de ejecutar la action
// de una — solo al confirmar corre el mismo cuerpo de siempre. Sin este
// prop (como en "Tu día") el comportamiento es idéntico al de antes.
//
// `requireNote` (opcional, bloques con plan_blocks.pide_motivo=true): el
// click abre MissedWithNoteDialog en vez de ejecutar de una — el motivo
// escrito ahí viaja como campo "note" agregado a `fields` antes de correr
// la action. Cancelar no marca nada (ni la action corre).
export function SafeActionButton({
  action,
  fields,
  className,
  disabled,
  onResult,
  ariaLabel,
  confirm,
  requireNote,
  children,
}: {
  action: (formData: FormData) => Promise<unknown> | void;
  fields: Record<string, string>;
  className?: string;
  disabled?: boolean;
  onResult?: (result: unknown) => void;
  ariaLabel?: string;
  confirm?: { title: ReactNode };
  requireNote?: boolean;
  children: ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  useBusyGuard(pending);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);

  function runAction(extraFields?: Record<string, string>) {
    startTransition(async () => {
      try {
        const fd = new FormData();
        for (const [k, v] of Object.entries(fields)) fd.set(k, v);
        if (extraFields) for (const [k, v] of Object.entries(extraFields)) fd.set(k, v);
        const result = await action(fd);
        if (onResult) onResult(result);
        else defaultOnResult(result, toast);
        maybeShowReminder(result, fields);
        setNoteOpen(false);
        router.refresh();
      } catch (err) {
        if (isStaleServerActionError(err)) {
          toast.show({ message: "Hay una versión nueva, recargando…", tone: "error" });
          window.location.reload();
          return;
        }
        toast.show({ message: err instanceof Error ? err.message : "Algo salió mal.", tone: "error" });
      }
    });
  }

  function handleClick() {
    if (requireNote) {
      setNoteOpen(true);
      return;
    }
    if (confirm) {
      setConfirmOpen(true);
      return;
    }
    runAction();
  }

  return (
    <>
      <button type="button" onClick={handleClick} disabled={disabled || pending} className={className} aria-label={ariaLabel}>
        {children}
      </button>
      {confirm && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={confirm.title}
          confirmLabel="Confirmar"
          cancelLabel="Cancelar"
          tone="neutral"
          action={() => {
            setConfirmOpen(false);
            runAction();
          }}
        />
      )}
      {requireNote && (
        <MissedWithNoteDialog
          open={noteOpen}
          onOpenChange={setNoteOpen}
          pending={pending}
          onConfirm={(note) => runAction({ note })}
        />
      )}
    </>
  );
}
