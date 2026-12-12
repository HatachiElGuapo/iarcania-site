"use client";

import { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { SafeActionButton } from "./safe-action-button";
import { toggleLogToday } from "./habitos/actions";
import { useHabitOccurrenceControls, OccurrenceButtons } from "./occurrence-controls";
import { DeferButton } from "./plan/defer-button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { CompactModalCard, BottomSheetModal } from "./compact-modal-card";
import { PlanCheckButton, PlanMissedButton } from "./plan/block-check";
import { setCheck } from "./plan/actions";
import { CounterControls } from "./plan/counter-controls";
import type { HabitNode } from "@/lib/plan/sub-habits";
import { HabitIcon } from "@/lib/icons/habit-icons";
import type { SecondaryBand, SecondaryEntry } from "@/lib/plan/secondary";

const BAND_LABEL: Record<SecondaryBand, string> = { manana: "Mañana", tarde: "Tarde", noche: "Noche" };
const BANDS: SecondaryBand[] = ["manana", "tarde", "noche"];

// Marca/desmarca `id` y toda su descendencia, y recalcula cada ancestro
// en el camino de vuelta (done = ya estaba done || todos sus hijos
// quedaron done) — mismo criterio y misma lógica que cascadeDoneLocal en
// habit-tree-dnd.tsx; se duplica acá (es chica) para no acoplar este
// archivo, sin drag, a ese.
function cascadeDoneLocal(nodes: HabitNode[], targetId: string, done: boolean): HabitNode[] {
  function setAll(n: HabitNode): HabitNode {
    return { ...n, done, children: n.children.map(setAll) };
  }
  function walk(list: HabitNode[]): { list: HabitNode[]; found: boolean } {
    let found = false;
    const next = list.map((n) => {
      if (n.activityId === targetId) {
        found = true;
        return setAll(n);
      }
      if (n.children.length > 0) {
        const res = walk(n.children);
        if (res.found) {
          found = true;
          // skipped sale del conteo, igual que en lib/plan/sub-habits.ts.
          const relevant = res.list.filter((c) => c.status !== "skipped");
          const allChildrenDone = relevant.length > 0 && relevant.every((c) => c.done);
          return { ...n, children: res.list, done: done ? n.done || allChildrenDone : allChildrenDone };
        }
      }
      return n;
    });
    return { list: next, found };
  }
  return walk(nodes).list;
}

export function cascadeDoneInGroups(
  groups: Record<SecondaryBand, SecondaryEntry[]>,
  activityId: string,
  done: boolean,
): Record<SecondaryBand, SecondaryEntry[]> {
  function updateEntries(entries: SecondaryEntry[]): SecondaryEntry[] {
    return entries.map((e) => ({ ...e, node: cascadeDoneLocal([e.node], activityId, done)[0] }));
  }
  return { manana: updateEntries(groups.manana), tarde: updateEntries(groups.tarde), noche: updateEntries(groups.noche) };
}

// Actualiza currentValue de `activityId` dentro del árbol (mismo patrón
// que updateNodeValue en habit-tree-dnd.tsx) — se usa junto con
// cascadeDoneInGroups cuando CounterControls cruza la meta: primero el
// valor, después el done.
function updateValueLocal(nodes: HabitNode[], targetId: string, value: number): HabitNode[] {
  return nodes.map((n) =>
    n.activityId === targetId
      ? { ...n, currentValue: value }
      : { ...n, children: updateValueLocal(n.children, targetId, value) },
  );
}

export function updateValueInGroups(
  groups: Record<SecondaryBand, SecondaryEntry[]>,
  activityId: string,
  value: number,
): Record<SecondaryBand, SecondaryEntry[]> {
  function updateEntries(entries: SecondaryEntry[]): SecondaryEntry[] {
    return entries.map((e) => ({ ...e, node: updateValueLocal([e.node], activityId, value)[0] }));
  }
  return { manana: updateEntries(groups.manana), tarde: updateEntries(groups.tarde), noche: updateEntries(groups.noche) };
}

export function countTotals(groups: Record<SecondaryBand, SecondaryEntry[]>) {
  const entries = [...groups.manana, ...groups.tarde, ...groups.noche];
  return { total: entries.length, done: entries.filter((e) => e.node.done).length };
}

// "Revisado" = tiene su propio ✓ (done) o ✗ (missed) — a diferencia de
// countTotals (que solo cuenta hecho), cuenta cualquier secundario ya
// tocado. Usado para decidir si falta alguno antes de ofrecer cerrar el
// bloque completo (PastSecondaryDropdown/PastSecondaryRow más abajo).
export function countReviewed(groups: Record<SecondaryBand, SecondaryEntry[]>) {
  const entries = [...groups.manana, ...groups.tarde, ...groups.noche];
  const reviewed = entries.filter((e) => e.node.done || e.node.status === "missed").length;
  const hasMissed = entries.some((e) => e.node.status === "missed");
  return { total: entries.length, reviewed, hasMissed };
}

function SecondaryRow({
  node,
  date,
  depth,
  onToggled,
  onCounterChanged,
}: {
  node: HabitNode;
  date: string;
  depth: number;
  onToggled: (activityId: string, done: boolean) => void;
  onCounterChanged: (activityId: string, value: number, done: boolean) => void;
}) {
  // Igual que el árbol del Plan: abierto si tiene hijos pendientes,
  // cerrado si ya está completo — sin persistencia acá (no es un árbol
  // arrastrable, es un recordatorio aparte, más simple).
  const [collapsed, setCollapsed] = useState(node.children.length > 0 && node.done);
  const toast = useToast();
  const hasChildren = node.children.length > 0;
  // Solo ✗ (sin ⏭ — hábitos solo tienen ✓/✗) — el ✓ sigue por
  // SafeActionButton+cascadeDoneLocal (cascada real a descendientes/
  // ancestros), igual que en habit-tree-dnd.tsx.
  const {
    status: nodeStatus,
    pending: markPending,
    tapMissed,
    canMissed,
  } = useHabitOccurrenceControls(node.activityId, date, node.status);

  function onResult(result: unknown) {
    if (!result || typeof result !== "object") return;
    const r = result as { done: boolean; toastMessage: string | null };
    onToggled(node.activityId, r.done);
    if (r.toastMessage) toast.show({ message: r.toastMessage, tone: "success" });
  }

  function onCounterResult(activityId: string, value: number, done: boolean, toastMessage: string | null) {
    onCounterChanged(activityId, value, done);
    if (toastMessage) toast.show({ message: toastMessage, tone: "success" });
  }

  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1">
        {Array.from({ length: depth }).map((_, i) => (
          <span key={i} className="w-[14px] shrink-0 border-l border-line" />
        ))}
        {hasChildren ? (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            title={collapsed ? "Expandir" : "Minimizar"}
            className="focus-ring flex h-5 w-4 shrink-0 items-center justify-center text-[10px] text-ink-dim hover:text-ink"
          >
            {collapsed ? "▸" : "▾"}
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        {node.targetValue != null ? (
          <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
            <div className="flex min-w-0 items-center gap-2">
              <SafeActionButton
                action={toggleLogToday}
                fields={{ activityId: node.activityId, date }}
                onResult={onResult}
                className={`focus-ring flex h-4 w-4 shrink-0 items-center justify-center rounded-ui border text-[10px] ${
                  node.done ? "border-accent bg-accent text-white" : "border-line-strong text-transparent"
                }`}
              >
                ✓
              </SafeActionButton>
              <HabitIcon icon={node.icon} className="h-3.5 w-3.5 shrink-0 text-ink-dim" />
              <span
                className={`min-w-0 flex-1 break-words text-[12px] ${
                  node.done || nodeStatus === "missed" ? "text-ink-dim line-through" : nodeStatus === "skipped" ? "text-ink-dim" : "text-ink"
                }`}
              >
                {node.name}
              </span>
              <span className="shrink-0 text-[11px] tabular-nums text-ink-dim">
                {node.currentValue}/{node.targetValue}
                {node.unit ? ` ${node.unit}` : ""}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent"
                style={{ width: `${Math.min(100, (node.currentValue / node.targetValue) * 100)}%` }}
              />
            </div>
            <div className="flex items-center gap-1.5">
              <CounterControls activityId={node.activityId} countSteps={node.countSteps} date={date} onChanged={onCounterResult} />
              <OccurrenceButtons status={nodeStatus} canMissed={canMissed} onMissed={tapMissed} disabled={markPending} />
            </div>
          </div>
        ) : (
          <>
            <SafeActionButton
              action={toggleLogToday}
              fields={{ activityId: node.activityId, date }}
              onResult={onResult}
              className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-ui py-0.5 text-left transition-colors duration-120 hover:bg-surface-2"
            >
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-ui border text-[10px] ${
                  node.done ? "border-accent bg-accent text-white" : "border-line-strong text-transparent"
                }`}
              >
                ✓
              </span>
              <HabitIcon icon={node.icon} className="h-3.5 w-3.5 shrink-0 text-ink-dim" />
              <span
                className={`min-w-0 flex-1 break-words text-[12px] ${
                  node.done || nodeStatus === "missed" ? "text-ink-dim line-through" : nodeStatus === "skipped" ? "text-ink-dim" : "text-ink"
                }`}
              >
                {node.name}
              </span>
            </SafeActionButton>
            <OccurrenceButtons status={nodeStatus} canMissed={canMissed} onMissed={tapMissed} disabled={markPending} />
          </>
        )}
      </div>
      {hasChildren && !collapsed && (
        <div className="flex flex-col gap-0.5">
          {node.children.map((c) => (
            <SecondaryRow
              key={c.activityId}
              node={c}
              date={date}
              depth={depth + 1}
              onToggled={onToggled}
              onCounterChanged={onCounterChanged}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// Exportado también para el modal de "Progreso del día" (day-progress-
// panel.tsx) — reusa la misma fila (hora · bloque, checkbox/contador,
// DeferButton) para su grupo "Secundarios", sin el agrupado por franja de
// SecondaryModalContent (ahí van todos juntos, ordenados por hora).
export function SecondaryGroupEntry({
  entry,
  date,
  onToggled,
  onCounterChanged,
  hideDefer = false,
}: {
  entry: SecondaryEntry;
  date: string;
  onToggled: (activityId: string, done: boolean) => void;
  onCounterChanged: (activityId: string, value: number, done: boolean) => void;
  hideDefer?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-ui border border-line bg-surface px-2 py-1.5">
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-[10px] text-ink-dim">
          <span className="tabular-nums">{entry.dueTime}</span>
          <span className="min-w-0 flex-1 break-words">· {entry.blockText}</span>
        </div>
        {!hideDefer && (
          <DeferButton date={date} blockId={entry.blockId} text={entry.blockText} startTime={entry.blockStartTime} />
        )}
      </div>
      <SecondaryRow node={entry.node} date={date} depth={0} onToggled={onToggled} onCounterChanged={onCounterChanged} />
    </div>
  );
}

// Exportado también para el bloque de Plan kind="secundarios" (día-event-
// row.tsx/mobile-day-row.tsx) — misma lista agrupada por franja, sin el
// envoltorio de CompactModalCard.
export function SecondaryModalContent({
  groups,
  date,
  onToggled,
  onCounterChanged,
  hideDefer = false,
  emptyText = "Sin secundarios pendientes hoy.",
}: {
  groups: Record<SecondaryBand, SecondaryEntry[]>;
  date: string;
  onToggled: (activityId: string, done: boolean) => void;
  onCounterChanged: (activityId: string, value: number, done: boolean) => void;
  hideDefer?: boolean;
  emptyText?: string;
}) {
  const { total } = countTotals(groups);
  if (total === 0) {
    return <p className="px-3.5 py-3 text-xs text-ink-muted">{emptyText}</p>;
  }
  return (
    <div className="flex flex-col gap-3 p-3.5">
      {BANDS.map((band) =>
        groups[band].length === 0 ? null : (
          <div key={band} className="flex flex-col gap-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
              {BAND_LABEL[band]}
            </div>
            <div className="flex flex-col gap-1.5">
              {groups[band].map((entry) => (
                <SecondaryGroupEntry
                  key={entry.node.activityId}
                  entry={entry}
                  date={date}
                  onToggled={onToggled}
                  onCounterChanged={onCounterChanged}
                  hideDefer={hideDefer}
                />
              ))}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

// Tarjeta compacta "Secundarios" — en reposo solo "Secundarios · X/Y hoy"
// y cuántos están pendientes (hora ya pasada, sin marcar). Al tocarla
// abre un modal (centrado y ancho en escritorio, hoja a pantalla
// completa en móvil — una sola marca responsive, no dos componentes
// distintos) con el árbol completo. `pendingActivityIds` es la misma
// lista que ya usa el panel de Pendientes (getPendingSecondaryHabits) —
// acá solo sirve para decidir el contador "N pendientes" y para poder
// restarle en vivo cuando se marca algo, sin tener que recalcular horas
// ni el corte de "Dormir" en el cliente.
export function SecondaryCard({
  groups: initialGroups,
  pendingActivityIds,
  date,
}: {
  groups: Record<SecondaryBand, SecondaryEntry[]>;
  pendingActivityIds: string[];
  date: string;
}) {
  const [groups, setGroups] = useState(initialGroups);
  const [clearedPendingIds, setClearedPendingIds] = useState<Set<string>>(new Set());

  // Cuando llegan props nuevas (tras router.refresh(), ej. al marcar
  // algo) hay que resincronizar el árbol local, igual que HabitTreeDnd.
  useEffect(() => {
    setGroups(initialGroups);
  }, [initialGroups]);

  function onToggled(activityId: string, done: boolean) {
    setGroups((g) => cascadeDoneInGroups(g, activityId, done));
    setClearedPendingIds((prev) => {
      const next = new Set(prev);
      if (done && pendingActivityIds.includes(activityId)) next.add(activityId);
      else if (!done) next.delete(activityId);
      return next;
    });
  }

  function onCounterChanged(activityId: string, value: number, done: boolean) {
    setGroups((g) => cascadeDoneInGroups(updateValueInGroups(g, activityId, value), activityId, done));
    setClearedPendingIds((prev) => {
      const next = new Set(prev);
      if (done && pendingActivityIds.includes(activityId)) next.add(activityId);
      else if (!done) next.delete(activityId);
      return next;
    });
  }

  const { total, done } = countTotals(groups);
  const pendingCount = pendingActivityIds.filter((id) => !clearedPendingIds.has(id)).length;

  return (
    <CompactModalCard
      label="Secundarios"
      title="Secundarios"
      summary={
        <>
          {pendingCount > 0 && (
            <span className="text-danger/80">
              {pendingCount} pendiente{pendingCount === 1 ? "" : "s"}
            </span>
          )}
          <span className="tabular-nums">
            {done}/{total} hoy
          </span>
        </>
      }
    >
      <SecondaryModalContent groups={groups} date={date} onToggled={onToggled} onCounterChanged={onCounterChanged} />
    </CompactModalCard>
  );
}

// Ventana de los secundarios de un día YA PASADO (hoy: los de ayer) desde
// la fila del bloque "Secundarios" en "Plan · sin marcar". Modo controlado
// (`open`/`onOpenChange`, ver PastSecondaryRowButtons): la fila entera es
// el disparador, así que acá no se pinta ningún botón propio — BottomSheetModal
// es un portal a document.body, no afecta el layout de la fila aunque se
// renderice adentro suyo. Sin controlar (`open` no definido) usa su propio
// CompactModalCard con botón "Ver secundarios", para poder seguir usándose
// suelto si hiciera falta en otro lado.
//
// Muestra el día completo (Mañana/Tarde/Noche, sin el filtro por hora de
// fin del bloque que usa el bloque de hoy) para poder marcar uno por uno
// lo que sí se hizo — ej. Dientes 1 de 3, sin hilo, lectura sí. Todo se
// guarda con `date` (la fecha de ayer). Sin "Aplazar": no aplica a un día
// que ya pasó.
//
// `blockId` es del bloque "Secundarios" de ESE día — al quedar TODOS
// revisados (✓ o ✗, no solo hecho — ver countReviewed) acá adentro, nunca
// al abrir ya completo (ver `didMountRef`), se ofrece cerrar el bloque:
// si todos quedaron ✓, "Sí, cerrar" lo marca done; si hay algún ✗, "Cerrar
// bloque" lo marca missed — mismos PlanCheckButton/PlanMissedButton que
// usa el resto del Plan, para el mismo toast de racha.
export function PastSecondaryDropdown({
  groups: initialGroups,
  date,
  blockId,
  className = "",
  open: openProp,
  onOpenChange,
}: {
  groups: Record<SecondaryBand, SecondaryEntry[]>;
  date: string;
  blockId: string;
  className?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const controlled = openProp !== undefined;
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlled ? openProp : internalOpen;
  const setOpen = controlled ? onOpenChange ?? (() => {}) : setInternalOpen;
  const [groups, setGroups] = useState(initialGroups);
  // Solo se muestra al COMPLETAR el último revisado en este momento (nunca
  // al abrir con todo ya revisado) — desmarcar algo lo oculta, para que si
  // se vuelve a completar más tarde pregunte otra vez. `didMountRef` evita
  // que la primera sincronización de props (al abrir) cuente como cambio.
  const [showConfirm, setShowConfirm] = useState(false);
  const didMountRef = useRef(false);

  useEffect(() => {
    setGroups(initialGroups);
    if (didMountRef.current) {
      const { total, reviewed } = countReviewed(initialGroups);
      setShowConfirm(total > 0 && reviewed === total);
    }
    didMountRef.current = true;
  }, [initialGroups]);

  function afterChange(next: Record<SecondaryBand, SecondaryEntry[]>) {
    const { total, reviewed } = countReviewed(next);
    setShowConfirm(total > 0 && reviewed === total);
  }

  function onToggled(activityId: string, done: boolean) {
    const next = cascadeDoneInGroups(groups, activityId, done);
    setGroups(next);
    afterChange(next);
  }

  function onCounterChanged(activityId: string, value: number, done: boolean) {
    const next = cascadeDoneInGroups(updateValueInGroups(groups, activityId, value), activityId, done);
    setGroups(next);
    afterChange(next);
  }

  function onBlockClosed() {
    setShowConfirm(false);
    setOpen(false);
  }

  const { total, done } = countTotals(groups);
  const { hasMissed } = countReviewed(groups);

  const body = (
    <>
      <SecondaryModalContent
        groups={groups}
        date={date}
        onToggled={onToggled}
        onCounterChanged={onCounterChanged}
        hideDefer
        emptyText="Ese día no tenía secundarios."
      />
      {showConfirm && (
        <div className="mx-3.5 mb-3.5 flex flex-col gap-2 rounded-ui border border-accent/30 bg-accent-soft p-3">
          <p className="text-[12px] text-ink">Marcaste todos los secundarios de ayer. ¿Cerrar el bloque?</p>
          <div className="flex gap-2">
            {hasMissed ? (
              <PlanMissedButton
                date={date}
                blockId={blockId}
                isMissed={false}
                onResult={onBlockClosed}
                className="focus-ring rounded-ui border border-danger bg-danger px-3 py-1.5 text-meta font-medium text-white"
              >
                Cerrar bloque
              </PlanMissedButton>
            ) : (
              <PlanCheckButton
                date={date}
                blockId={blockId}
                isDone={false}
                onResult={onBlockClosed}
                className="focus-ring rounded-ui border border-accent bg-accent px-3 py-1.5 text-meta font-medium text-white"
              >
                Sí, cerrar
              </PlanCheckButton>
            )}
            <button
              type="button"
              onClick={() => setShowConfirm(false)}
              className="focus-ring rounded-ui border border-line px-3 py-1.5 text-meta text-ink-muted"
            >
              Todavía no
            </button>
          </div>
        </div>
      )}
    </>
  );

  if (controlled) {
    return (
      <BottomSheetModal open={open} onOpenChange={setOpen} title="Secundarios de ayer">
        {body}
      </BottomSheetModal>
    );
  }

  return (
    <div className={className}>
      <CompactModalCard
        label="Ver secundarios"
        title="Secundarios de ayer"
        summary={<span className="tabular-nums">{done}/{total}</span>}
        open={open}
        onOpenChange={setOpen}
      >
        {body}
      </CompactModalCard>
    </div>
  );
}

// ✓/✗ de la fila "Secundarios" en "Plan · sin marcar" — a diferencia de
// cualquier otro bloque, el ✓ no cierra el bloque de un toque: abre la
// ventana de arriba (PastSecondaryDropdown, controlada — la fila entera
// es el disparador, sin su propio botón de apertura) para forzar a
// revisarlos antes. El ✗ cierra directo si ya no queda nada por revisar
// (`unreviewed === 0`); si falta algo, pide confirmar cuántos con
// ConfirmDialog antes de marcar missed.
export function PastSecondaryRowButtons({
  date,
  blockId,
  groups,
  checkClassName,
  missedClassName,
}: {
  date: string;
  blockId: string;
  groups: Record<SecondaryBand, SecondaryEntry[]>;
  checkClassName: string;
  missedClassName: string;
}) {
  const [open, setOpen] = useState(false);
  const { total, reviewed } = countReviewed(groups);
  const unreviewed = total - reviewed;

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={checkClassName} aria-label="Ver secundarios de ayer">
        ✓
      </button>
      {unreviewed > 0 ? (
        <ConfirmDialog
          trigger={
            <button type="button" className={missedClassName} aria-label="No lo hice">
              ✗
            </button>
          }
          title={`Te faltan ${unreviewed} secundario${unreviewed === 1 ? "" : "s"} sin revisar. ¿Marcar el bloque como no hecho?`}
          confirmLabel="Marcar como no hecho"
          action={async (fd) => {
            await setCheck(fd);
          }}
          hidden={{ date, blockId, status: "missed" }}
        />
      ) : (
        <PlanMissedButton date={date} blockId={blockId} isMissed={false} className={missedClassName}>
          ✗
        </PlanMissedButton>
      )}
      <PastSecondaryDropdown groups={groups} date={date} blockId={blockId} open={open} onOpenChange={setOpen} />
    </>
  );
}
