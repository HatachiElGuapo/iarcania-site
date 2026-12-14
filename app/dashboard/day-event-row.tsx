"use client";

import { useEffect, useState } from "react";
import type { AgendaEvent } from "@/lib/agenda/day-events";
import { fmtTime, fmtDuration } from "@/lib/agenda/time";
import { PlanBlockMenu } from "./plan/block-menu";
import { SubHabitsDropdown } from "./plan/block-check";
import { HabitTreeDnd } from "./plan/habit-tree-dnd";
import { ExtrasSection } from "./plan/extras-section";
import { useFlexibleBlockCollapse } from "./plan/flexible-collapse";
import { TaskHabitMenu } from "./day-row-menu";
import { useOccurrenceControls, OccurrenceButtons } from "./occurrence-controls";
import { BlockIcon } from "@/lib/icons/habit-icons";
import { planCardWrapperClass, planCardCheckboxClass } from "@/lib/plan/block-style";
import type { HabitNode } from "@/lib/plan/sub-habits";
import { cascadeDoneInGroups, countTotals, updateValueInGroups, SecondaryModalContent } from "./secondary-section";
import { filterSecondaryGroupsForBlock, type SecondaryBand, type SecondaryEntry } from "@/lib/plan/secondary-bands";

function countDeep(nodes: HabitNode[]): { done: number; total: number } {
  return nodes.reduce(
    (acc, n) => {
      const child = countDeep(n.children);
      return { done: acc.done + (n.done ? 1 : 0) + child.done, total: acc.total + 1 + child.total };
    },
    { done: 0, total: 0 },
  );
}

// Una fila de "Tu día". El contenido (hora, ícono, título, badge) va DENTRO
// de un <button type="submit"> que ocupa toda la fila — clickear en
// cualquier parte marca/desmarca, no solo un cuadradito. El control de
// "saltado" de Plan y el link de editar quedan aparte, afuera del botón
// grande, para no perder ese click más chico. El resaltado de "en
// curso"/"vencido" y la línea de "ahora" los agrega DayTimeline por
// fuera (BlockTimelineState/NowMarkerSlot) — esta fila no sabe nada de
// eso, solo pinta su propio contenido.
export function DayEventRow({
  ev,
  date,
  secondaryGroups,
  readOnly,
  confirmPersonName,
}: {
  ev: AgendaEvent;
  date: string;
  secondaryGroups?: Record<SecondaryBand, SecondaryEntry[]>;
  readOnly?: boolean;
  confirmPersonName?: string;
}) {
  const { status, pending, tapPrimary, tapMissed, tapSkipped, canMissed, canSkipped, confirmDialog } = useOccurrenceControls(
    ev,
    date,
    confirmPersonName,
  );
  const done = status === "done";
  const hasTree = (ev.habitChecks && ev.habitChecks.length > 0) || (ev.extras && ev.extras.length > 0) || false;
  const flexibleCount = ev.flexible ? countDeep(ev.habitChecks ?? []) : null;
  const isSecondaryBlock = ev.kind === "plan" && ev.planKind === "secundarios";

  const [secGroups, setSecGroups] = useState(secondaryGroups);
  useEffect(() => {
    if (secondaryGroups) setSecGroups(secondaryGroups);
  }, [secondaryGroups]);
  function onSecondaryToggled(activityId: string, done: boolean) {
    setSecGroups((g) => g && cascadeDoneInGroups(g, activityId, done));
  }
  function onSecondaryCounterChanged(activityId: string, value: number, done: boolean) {
    setSecGroups((g) => g && cascadeDoneInGroups(updateValueInGroups(g, activityId, value), activityId, done));
  }
  // El bloque "secundarios" solo muestra/cuenta Mañana+Tarde que vencen
  // antes de que termine ESTE bloque — Noche (y lo que vence después)
  // sigue en la tarjeta "Secundarios"/Pendientes, no acá.
  const secGroupsForBlock =
    isSecondaryBlock && secGroups ? filterSecondaryGroupsForBlock(secGroups, fmtTime(ev.start + ev.duration)) : null;
  const secTotals = secGroupsForBlock ? countTotals(secGroupsForBlock) : null;
  // Mismo plegado que un bloque flexible (useFlexibleBlockCollapse, ▸/▾
  // recordado en localStorage) — comparten blockId como clave, nunca
  // coinciden en el mismo bloque. El "done" que lo pliega solo es distinto:
  // en un flexible es el plan_check del bloque; acá es "no queda ningún
  // secundario pendiente" (sin secundarios hoy también pliega).
  const secondaryAllDone = secTotals ? secTotals.total === 0 || secTotals.done === secTotals.total : false;
  const { open: flexibleOpen, toggle: toggleFlexible } = useFlexibleBlockCollapse(
    ev.refId,
    isSecondaryBlock ? secondaryAllDone : done,
  );

  // Descartada (missed/skipped): atenuada — missed con acento rojo suave,
  // skipped en gris (sin rojo), igual tratamiento en MobileDayRow.
  // Hex literal porque el left-border de ListCard necesita un color de
  // verdad (style inline), no una clase — mismos valores que los tokens
  // danger/ink-dim de tailwind.config.ts, no inventados.
  const rowAccent = status === "missed" ? "#F87171" /* danger */ : status === "skipped" ? "#5A5870" /* ink-dim */ : ev.accent;

  const content = (
    <>
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-ui border text-[12px] ${planCardCheckboxClass(done)}`}
      >
        ✓
      </span>
      <div className="flex w-16 shrink-0 flex-col items-start leading-tight">
        <span className="text-meta tabular-nums text-ink-dim">
          {ev.flexible
            ? "—"
            : ev.autoTime
              ? "—"
              : ev.endLabel
                ? fmtTime(ev.start)
                : `${fmtTime(ev.start)}–${fmtTime(ev.start + ev.duration)}`}
        </span>
        {!ev.autoTime && !ev.flexible && !ev.endLabel && (
          <span className="text-[9.5px] tabular-nums text-ink-dim/70">{fmtDuration(ev.duration)}</span>
        )}
      </div>
      {ev.kind === "plan" ? (
        <BlockIcon kind={ev.planKind ?? null} className="h-[17px] w-[17px] shrink-0 text-ink-dim" />
      ) : (
        <span className="shrink-0 text-[17px]">{ev.icon}</span>
      )}
      <div className="min-w-0 flex-1">
        <span
          className={`block truncate text-body ${
            done || status === "missed" ? "text-ink-dim line-through" : status === "skipped" ? "text-ink-dim" : "text-ink"
          }`}
        >
          {ev.title}
          {ev.flexible && (
            <span className="text-meta text-ink-dim">
              {" "}
              · cuando lo hagas
              {flexibleCount && flexibleCount.total > 0 && ` · ${flexibleCount.done}/${flexibleCount.total}`}
            </span>
          )}
          {isSecondaryBlock && secTotals && (
            <span className="text-meta text-ink-dim"> · {secTotals.done}/{secTotals.total} secundarios</span>
          )}
        </span>
      </div>
      <span
        className="shrink-0 rounded-full px-2 py-0.5 text-[10px]"
        style={{ background: `${rowAccent}22`, color: rowAccent }}
      >
        {ev.badge}
      </span>
    </>
  );

  const isPlanBlock = ev.kind === "plan";

  return (
    <div
      className={`${
        isPlanBlock
          ? `my-1 flex flex-col gap-1 rounded-ui-lg border px-3 py-1 ${planCardWrapperClass(done)}`
          : "flex flex-col gap-1 px-3.5 py-1"
      } ${status === "missed" || status === "skipped" ? "opacity-60" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={tapPrimary}
          disabled={readOnly || pending}
          className="focus-ring flex min-w-0 flex-1 items-center gap-3 rounded-ui py-2.5 text-left transition-colors duration-120 hover:bg-surface-2"
        >
          {content}
        </button>
        <OccurrenceButtons
          status={status}
          canMissed={canMissed}
          canSkipped={canSkipped}
          onMissed={tapMissed}
          onSkipped={tapSkipped}
          disabled={readOnly || pending}
        />
        {((ev.flexible && hasTree) || isSecondaryBlock) && (
          <button
            type="button"
            onClick={toggleFlexible}
            title={flexibleOpen ? "Minimizar" : "Expandir"}
            className="focus-ring flex h-7 w-6 shrink-0 items-center justify-center text-[12px] text-ink-dim hover:text-ink"
          >
            {flexibleOpen ? "▾" : "▸"}
          </button>
        )}
        {ev.kind === "plan" && (
          <PlanBlockMenu date={date} blockId={ev.refId} startTime={fmtTime(ev.start)} text={ev.title} pideMotivo={ev.pideMotivo} marcaSecundarios={ev.marcaSecundarios} />
        )}
        {ev.itemType === "task" && ev.itemId && (
          <TaskHabitMenu kind="task" id={ev.itemId} date={date} startTime={ev.autoTime ? "" : fmtTime(ev.start)} title={ev.title} />
        )}
        {(ev.itemType === "habit" || ev.itemType === "habito") && ev.itemId && (
          <TaskHabitMenu kind="habit" id={ev.itemId} date={date} startTime={ev.autoTime ? "" : fmtTime(ev.start)} title={ev.title} />
        )}
        {ev.editHref && ev.kind !== "plan" && ev.itemType !== "task" && ev.itemType !== "habit" && ev.itemType !== "habito" && (
          <a href={ev.editHref} className="shrink-0 px-1 text-meta text-ink-dim hover:text-ink">
            ⋯
          </a>
        )}
      </div>
      {isSecondaryBlock && secGroupsForBlock && flexibleOpen && (
        <div className="ml-9">
          <SecondaryModalContent
            groups={secGroupsForBlock}
            date={date}
            onToggled={onSecondaryToggled}
            onCounterChanged={onSecondaryCounterChanged}
          />
        </div>
      )}
      {!isSecondaryBlock &&
        hasTree &&
        (ev.flexible ? (
          flexibleOpen && (
            <div className="ml-9">
              {ev.habitChecks && ev.habitChecks.length > 0 && (
                <div className="rounded-ui border border-line bg-surface-sunken p-1.5">
                  <HabitTreeDnd date={date} blockId={ev.refId} subHabits={ev.habitChecks} confirmPersonName={confirmPersonName} />
                </div>
              )}
              <ExtrasSection date={date} blockId={ev.refId} extras={ev.extras ?? []} />
            </div>
          )
        ) : (
          <div className="ml-9">
            <SubHabitsDropdown
              date={date}
              blockId={ev.refId}
              subHabits={ev.habitChecks ?? []}
              extras={ev.extras ?? []}
              confirmPersonName={confirmPersonName}
            />
          </div>
        ))}
      {status === "missed" && ev.note && <p className="ml-9 text-[11px] text-ink-dim">Motivo: {ev.note}</p>}
      {confirmDialog}
    </div>
  );
}
