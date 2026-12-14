"use client";

import { useToast } from "@/components/ui/toast";
import { SafeActionButton } from "../safe-action-button";
import { setCheck, type SetCheckResult } from "./actions";
import { HabitTreeDnd } from "./habit-tree-dnd";
import { ExtrasSection } from "./extras-section";
import type { HabitNode } from "@/lib/plan/sub-habits";
import type { PlanExtra } from "@/lib/plan/extras";
import {
  pickBlockPraise,
  streakMilestoneCrossed,
  pickStreakMilestoneMessage,
  pickProtectorGainedMessage,
} from "@/lib/plan/praise";

function usePlanToast() {
  const toast = useToast();
  return (result: unknown) => {
    if (!result || typeof result !== "object") return;
    const r = result as SetCheckResult;
    if (!r.done) return;
    const milestone = streakMilestoneCrossed(r.streakBefore, r.streakAfter);
    if (milestone) {
      toast.show({ message: pickStreakMilestoneMessage(milestone), tone: "success" });
    } else if (r.protectorsAfter > r.protectorsBefore) {
      toast.show({ message: pickProtectorGainedMessage(), tone: "success" });
    } else {
      toast.show({ message: pickBlockPraise(r), tone: "success" });
    }
  };
}

// Checkbox principal de un bloque — ✓ hecho / ✗ no lo hice, con toast de
// felicitación/racha. Usado en la grilla de escritorio y en la lista móvil
// (ver `compact`, que cambia solo el tamaño). `onResult` opcional corre
// DESPUÉS del toast — para que un llamador (ej. PastSecondaryDropdown)
// pueda reaccionar al cierre del bloque sin perder el toast de racha.
export function PlanCheckButton({
  date,
  blockId,
  isDone,
  className,
  disabled,
  onResult: onResultExtra,
  children,
}: {
  date: string;
  blockId: string;
  isDone: boolean;
  className?: string;
  disabled?: boolean;
  onResult?: (result: SetCheckResult) => void;
  children: React.ReactNode;
}) {
  const showToast = usePlanToast();
  function onResult(result: unknown) {
    showToast(result);
    onResultExtra?.(result as SetCheckResult);
  }
  return (
    <SafeActionButton
      action={setCheck}
      fields={{ date, blockId, status: isDone ? "" : "done" }}
      disabled={disabled}
      onResult={onResult}
      ariaLabel="Marcar hecho"
      className={className}
    >
      {children}
    </SafeActionButton>
  );
}

// "No lo hice" — cuenta como fallo de racha/cumplimiento (ver
// lib/plan/streak-pure.ts), a diferencia del extinto PlanSkipButton
// ('skipped', neutral). Tocar de nuevo el estado activo lo vuelve a
// pendiente. `onResult` opcional, mismo propósito que en PlanCheckButton.
export function PlanMissedButton({
  date,
  blockId,
  isMissed,
  className,
  disabled,
  onResult: onResultExtra,
  children,
  pideMotivo = false,
}: {
  date: string;
  blockId: string;
  isMissed: boolean;
  className?: string;
  disabled?: boolean;
  onResult?: (result: SetCheckResult) => void;
  children: React.ReactNode;
  // true = este bloque pide motivo obligatorio (ver plan_blocks.pide_motivo)
  // — el click abre MissedWithNoteDialog en vez de marcar de una. Solo
  // aplica al ENTRAR a missed, no al desmarcar.
  pideMotivo?: boolean;
}) {
  const showToast = usePlanToast();
  function onResult(result: unknown) {
    showToast(result);
    onResultExtra?.(result as SetCheckResult);
  }
  return (
    <SafeActionButton
      action={setCheck}
      fields={{ date, blockId, status: isMissed ? "" : "missed" }}
      disabled={disabled}
      onResult={onResult}
      ariaLabel="No lo hice"
      className={className}
      requireNote={pideMotivo && !isMissed}
    >
      {children}
    </SafeActionButton>
  );
}

// Desplegable de hábitos de primer nivel de un bloque — TODOS, incluido el
// que comparte nombre con el bloque. Cada uno (y sus hijos/nietos) se
// marca aparte con toggleLogToday, sin afectar el check del bloque. El
// árbol en sí (sangría, línea guía, drag-and-drop) vive en HabitTreeDnd.
export function SubHabitsDropdown({
  date,
  blockId,
  subHabits,
  extras = [],
  confirmPersonName,
}: {
  date: string;
  blockId: string;
  subHabits: HabitNode[];
  extras?: PlanExtra[];
  confirmPersonName?: string;
}) {
  function countDeep(nodes: HabitNode[]): { done: number; total: number } {
    return nodes.reduce(
      (acc, n) => {
        const child = countDeep(n.children);
        return { done: acc.done + (n.done ? 1 : 0) + child.done, total: acc.total + 1 + child.total };
      },
      { done: 0, total: 0 },
    );
  }

  if (subHabits.length === 0 && extras.length === 0) return null;
  const { done, total } = countDeep(subHabits);

  return (
    <details className="mt-1.5" open>
      <summary className="cursor-pointer text-[10.5px] text-ink-dim hover:text-ink">
        Hábitos ({done}/{total})
      </summary>
      {subHabits.length > 0 && (
        <div className="mt-1.5 rounded-ui border border-line bg-surface-sunken p-1.5">
          <HabitTreeDnd date={date} blockId={blockId} subHabits={subHabits} confirmPersonName={confirmPersonName} />
        </div>
      )}
      <ExtrasSection date={date} blockId={blockId} extras={extras} />
    </details>
  );
}
