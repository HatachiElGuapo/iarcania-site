"use client";

import { cx, ListCard } from "@/components/ui";
import { useHabitOccurrenceControls, OccurrenceButtons } from "../occurrence-controls";
import type { OccurrenceStatus } from "@/lib/agenda/day-events";
import type { ScriptOption } from "@/lib/scripts-picker";
import type { BookOption } from "@/lib/books-picker";

export type Habit = { id: string; name: string; horaSugerida: string | null };
export type WorkItem = { id: string; text: string; notes: string | null; scriptId: string | null; bookId: string | null };

const CANAL_ICON: Record<string, string> = { iarcania: "🟣", voidstoic: "🔵" };

export function WorkItemBody({
  h,
  workItem,
  itemsTotal,
  totalDone,
  scripts,
  books,
}: {
  h: Habit;
  workItem: WorkItem | null;
  itemsTotal: number;
  totalDone: number;
  scripts: ScriptOption[];
  books: BookOption[];
}) {
  const linkedScript = workItem?.scriptId ? scripts.find((s) => s.id === workItem.scriptId) : undefined;
  const linkedBook = workItem?.bookId ? books.find((b) => b.id === workItem.bookId) : undefined;
  const itemPosition = itemsTotal ? (totalDone % itemsTotal) + 1 : null;

  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-baseline gap-2">
        <span className="text-[13px] font-medium text-ink-muted">{h.name}</span>
        {itemPosition && (
          <span className="shrink-0 text-[10.5px] text-ink-dim">
            item {itemPosition}/{itemsTotal}
          </span>
        )}
      </div>
      {workItem ? (
        <>
          <div className="text-sm text-ink">{workItem.text}</div>
          {workItem.notes && <div className="mt-0.5 text-[11px] text-ink-dim">{workItem.notes}</div>}
          {(linkedScript || linkedBook) && (
            <div className="mt-1 flex flex-wrap gap-1.5">
              {linkedScript && (
                <a
                  href={`/dashboard/guiones?canal=${linkedScript.canal}&open=${linkedScript.id}#script-${linkedScript.id}`}
                  className="rounded-full border border-accent/40 bg-accent-soft px-2 py-0.5 text-[10.5px] text-ink hover:underline"
                >
                  {CANAL_ICON[linkedScript.canal] ?? "🎬"} {linkedScript.title}
                </a>
              )}
              {linkedBook && (
                <span className="rounded-full border border-line px-2 py-0.5 text-[10.5px] text-ink-muted">
                  📖 {linkedBook.title}
                </span>
              )}
            </div>
          )}
        </>
      ) : (
        <div className="text-sm text-ink-dim">Sin items en la lista — agrégalos desde el hábito.</div>
      )}
    </div>
  );
}

// ✓/✗/⏭ de un hábito en /dashboard/habitos — mismo hook y mismo
// componente de botones que "Tu día" (occurrence-controls.tsx) y la
// tarjeta "Hábitos" del dashboard: misma Server Action, mismo toast con
// Deshacer, así que marcar en cualquiera de los tres lugares se refleja
// en los demás al recargar (todos leen la misma fila de activity_logs).
// Vicios (freq='recurrente') solo tienen ✓/✗, sin ⏭.
export function HabitRow({
  h,
  freq,
  date,
  status,
  workItem = null,
  itemsTotal = 0,
  totalDone = 0,
  scripts = [],
  books = [],
}: {
  h: Habit;
  freq: string;
  date: string;
  status: OccurrenceStatus;
  workItem?: WorkItem | null;
  itemsTotal?: number;
  totalDone?: number;
  scripts?: ScriptOption[];
  books?: BookOption[];
}) {
  const { status: liveStatus, pending, tapPrimary, tapMissed, tapSkipped, canMissed, canSkipped } = useHabitOccurrenceControls(
    h.id,
    date,
    status,
    { allowSkip: freq !== "recurrente" },
  );
  const done = liveStatus === "done";

  if (freq === "trabajo") {
    return (
      <div className="flex items-start gap-3 rounded-ui border border-line bg-surface px-3.5 py-2">
        <button
          type="button"
          onClick={tapPrimary}
          disabled={pending}
          aria-label="Marcar hecho hoy"
          className={cx(
            "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] text-white",
            done ? "border-accent bg-accent" : "border-line-strong",
          )}
        >
          {done ? "✓" : ""}
        </button>
        <WorkItemBody h={h} workItem={workItem} itemsTotal={itemsTotal} totalDone={totalDone} scripts={scripts} books={books} />
        {h.horaSugerida && <span className="shrink-0 text-xs tabular-nums text-ink-dim">{h.horaSugerida}</span>}
        <OccurrenceButtons status={liveStatus} canMissed={canMissed} canSkipped={canSkipped} onMissed={tapMissed} onSkipped={tapSkipped} disabled={pending} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 rounded-ui border border-line bg-surface px-3.5 py-2">
      <button
        type="button"
        onClick={tapPrimary}
        disabled={pending}
        aria-label="Marcar hecho hoy"
        className={cx(
          "flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[9px] text-white",
          done ? "border-accent bg-accent" : "border-line-strong",
        )}
      >
        {done ? "✓" : ""}
      </button>
      <span className={cx("flex-1 text-sm", done || liveStatus === "missed" ? "text-ink-dim line-through" : "text-ink")}>
        {h.name}
      </span>
      {h.horaSugerida && <span className="text-xs tabular-nums text-ink-dim">{h.horaSugerida}</span>}
      <OccurrenceButtons status={liveStatus} canMissed={canMissed} canSkipped={canSkipped} onMissed={tapMissed} onSkipped={tapSkipped} disabled={pending} />
    </div>
  );
}

// Móvil · misma fila que <HabitRow>, con el shell <ListCard> (borde
// completo, 44px de objetivo táctil, texto a 15px) del resto de las
// pantallas móviles — mismos datos y mismas Server Actions.
export function MobileHabitRow({
  h,
  freq,
  date,
  status,
  workItem = null,
  itemsTotal = 0,
  totalDone = 0,
  scripts = [],
  books = [],
}: {
  h: Habit;
  freq: string;
  date: string;
  status: OccurrenceStatus;
  workItem?: WorkItem | null;
  itemsTotal?: number;
  totalDone?: number;
  scripts?: ScriptOption[];
  books?: BookOption[];
}) {
  const { status: liveStatus, pending, tapPrimary, tapMissed, tapSkipped, canMissed, canSkipped } = useHabitOccurrenceControls(
    h.id,
    date,
    status,
    { allowSkip: freq !== "recurrente" },
  );
  const done = liveStatus === "done";

  if (freq === "trabajo") {
    return (
      <ListCard>
        <button
          type="button"
          onClick={tapPrimary}
          disabled={pending}
          aria-label="Marcar hecho hoy"
          className={cx(
            "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] text-white",
            done ? "border-accent bg-accent" : "border-line-strong",
          )}
        >
          {done ? "✓" : ""}
        </button>
        <WorkItemBody h={h} workItem={workItem} itemsTotal={itemsTotal} totalDone={totalDone} scripts={scripts} books={books} />
        {h.horaSugerida && <span className="shrink-0 text-[11px] tabular-nums text-ink-dim">{h.horaSugerida}</span>}
        <OccurrenceButtons status={liveStatus} canMissed={canMissed} canSkipped={canSkipped} onMissed={tapMissed} onSkipped={tapSkipped} disabled={pending} />
      </ListCard>
    );
  }
  return (
    <ListCard>
      <button
        type="button"
        onClick={tapPrimary}
        disabled={pending}
        aria-label="Marcar hecho hoy"
        className={cx(
          "flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] text-white",
          done ? "border-accent bg-accent" : "border-line-strong",
        )}
      >
        {done ? "✓" : ""}
      </button>
      <span className={cx("min-w-0 flex-1 truncate text-[15px]", done || liveStatus === "missed" ? "text-ink-dim line-through" : "text-ink")}>
        {h.name}
      </span>
      {h.horaSugerida && <span className="shrink-0 text-[11px] tabular-nums text-ink-dim">{h.horaSugerida}</span>}
      <OccurrenceButtons status={liveStatus} canMissed={canMissed} canSkipped={canSkipped} onMissed={tapMissed} onSkipped={tapSkipped} disabled={pending} />
    </ListCard>
  );
}
