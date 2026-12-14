"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  moveBlockForDay,
  moveBlock,
  moveBlockToEndOfQueue,
  setCheck,
  getPlanCheck,
  updateBlockSchedule,
  setOverride,
  removeForDay,
  clearOverride,
  setBlockPideMotivo,
  setBlockMarcaSecundarios,
} from "./actions";
import { addPlanExtra } from "./extras-actions";
import { addDaysISO, weekdayMon0 } from "@/lib/date/bogota";
import { useToast } from "@/components/ui/toast";
import { BottomSheetModal } from "../compact-modal-card";

// Móvil · "⋯" de cada bloque de Rutinas — atrasar dentro del mismo día,
// mandarlo a mañana sin que se pierda, o anotar qué se hizo de verdad
// ("500 saltos", "medité 5 en vez de 20" — pedido explícito). Reusa
// moveBlockForDay tal cual (el mismo que usa arrastrar en Agenda) — acá
// solo calculamos el nuevo horario a partir del actual en vez de leerlo de
// un drag.
function addMinutes(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = Math.max(0, Math.min(23 * 60 + 50, h * 60 + m + minutes));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

// Fin propuesto cuando solo se puso inicio — +1h, recortada a 23:59.
function plusOneHour(hhmm: string): string {
  const total = Math.min(23 * 60 + 59, toMinutes(hhmm) + 60);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const WEEKDAY_LABELS = ["lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

type CheckRow = { status: string; note: string | null };

export function PlanBlockMenu({
  date,
  blockId,
  startTime,
  text,
  triggerClassName,
  pideMotivo: pideMotivoProp = false,
  marcaSecundarios: marcaSecundariosProp = false,
}: {
  date: string;
  blockId: string;
  startTime: string;
  text: string;
  triggerClassName?: string;
  // Valor actual de plan_blocks.pide_motivo — propiedad de la PLANTILLA
  // del bloque, no del día (viaja desde ResolvedBlock/AgendaEvent). El
  // interruptor de acá lo cambia con setBlockPideMotivo.
  pideMotivo?: boolean;
  // Igual que pideMotivo pero para plan_blocks.marca_secundarios — ver
  // setBlockMarcaSecundarios/cascadeBlockHabitsTx.
  marcaSecundarios?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [check, setCheckState] = useState<CheckRow | null>(null);
  const [pideMotivo, setPideMotivo] = useState(pideMotivoProp);
  const [marcaSecundarios, setMarcaSecundarios] = useState(marcaSecundariosProp);
  const [loadingCheck, setLoadingCheck] = useState(false);
  const [note, setNote] = useState("");
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [targetDate, setTargetDate] = useState("");
  const [extraTitle, setExtraTitle] = useState("");
  const [extraStart, setExtraStart] = useState("");
  const [extraEnd, setExtraEnd] = useState("");
  const [scheduleStart, setScheduleStart] = useState(startTime);
  const [scheduleEnd, setScheduleEnd] = useState("");
  const [overrideText, setOverrideText] = useState(text);
  const [confirmRemoveToday, setConfirmRemoveToday] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    setLoadingCheck(true);
    getPlanCheck({ blockId, date })
      .then((row) => {
        setCheckState(row);
        setNote(row?.note ?? "");
      })
      .finally(() => setLoadingCheck(false));
    setScheduleStart(startTime);
    setScheduleEnd("");
    setOverrideText(text);
    setConfirmRemoveToday(false);
    setPideMotivo(pideMotivoProp);
    setMarcaSecundarios(marcaSecundariosProp);
  }, [open, blockId, date, startTime, text, pideMotivoProp, marcaSecundariosProp]);

  const weekdayLabel = WEEKDAY_LABELS[weekdayMon0(date)];

  const isSkipped = check?.status === "skipped";

  function run(action: () => Promise<unknown>) {
    startTransition(async () => {
      try {
        await action();
        setOpen(false);
        router.refresh();
      } catch (err) {
        toast.show({ message: err instanceof Error ? err.message : "Algo salió mal.", tone: "error" });
      }
    });
  }

  const postpone = (minutes: number) =>
    run(() => moveBlockForDay({ date, blockId, startTime: addMinutes(startTime, minutes), mode: "move" }));

  const toTomorrow = () => run(() => moveBlock({ date, blockId, text, targetDate: addDaysISO(date, 1) }));
  const toChosenDate = () => {
    if (!targetDate) return;
    run(() => moveBlock({ date, blockId, text, targetDate }));
  };
  const toEndOfQueue = () => run(() => moveBlockToEndOfQueue({ date, blockId }));

  const toggleSkip = () =>
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      fd.set("status", isSkipped ? "" : "skipped");
      return setCheck(fd);
    });

  const togglePideMotivo = () => {
    const next = !pideMotivo;
    setPideMotivo(next); // optimista — se revierte en `run` si la action falla
    run(() => {
      const fd = new FormData();
      fd.set("blockId", blockId);
      fd.set("pideMotivo", String(next));
      return setBlockPideMotivo(fd);
    });
  };

  const toggleMarcaSecundarios = () => {
    const next = !marcaSecundarios;
    setMarcaSecundarios(next); // optimista — se revierte en `run` si la action falla
    run(() => {
      const fd = new FormData();
      fd.set("blockId", blockId);
      fd.set("marcaSecundarios", String(next));
      return setBlockMarcaSecundarios(fd);
    });
  };

  function onExtraStartChange(value: string) {
    setExtraStart(value);
    if (value && !extraEnd) setExtraEnd(plusOneHour(value));
  }

  // "Agregar solo hoy" — task suelta enlazada a este bloque, SOLO para
  // `date` (a diferencia de "Agregar subhábito" en el menú de cada
  // hábito, que es permanente). Vive en lib/plan/extras-actions.ts.
  const addExtra = () => {
    if (!extraTitle.trim()) return;
    if (extraStart && extraEnd && toMinutes(extraEnd) <= toMinutes(extraStart)) {
      toast.show({ message: "La hora de fin debe ser mayor que la de inicio.", tone: "error" });
      return;
    }
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      fd.set("title", extraTitle.trim());
      if (extraStart) fd.set("timeDue", extraStart);
      if (extraEnd) fd.set("timeEnd", extraEnd);
      return addPlanExtra(fd).then(() => {
        setExtraTitle("");
        setExtraStart("");
        setExtraEnd("");
      });
    });
  };

  const changeSchedule = (scope: "today" | "weekday" | "all") => {
    if (!scheduleStart || !scheduleEnd) return;
    if (toMinutes(scheduleEnd) <= toMinutes(scheduleStart)) {
      toast.show({ message: "La hora de fin debe ser mayor que la de inicio.", tone: "error" });
      return;
    }
    run(() => updateBlockSchedule({ date, blockId, startTime: scheduleStart, endTime: scheduleEnd, scope }));
  };

  // Guardar nota marca el bloque hecho (si no tenía ningún estado) o
  // conserva el que ya tenía (saltado sigue saltado, con su nota).
  const saveNote = () =>
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      fd.set("status", check?.status || "done");
      fd.set("note", note);
      return setCheck(fd);
    });

  // Texto de SOLO hoy (plan_overrides) — no toca la plantilla semanal.
  // "Restaurar" siempre visible: si no había override, clearOverride no
  // hace nada (no hay fila que borrar), así que no hace falta saber de
  // antemano si existe uno.
  const saveOverrideText = () => {
    if (!overrideText.trim() || overrideText.trim() === text) return;
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      fd.set("text", overrideText.trim());
      return setOverride(fd);
    });
  };
  const restoreOriginalText = () =>
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      return clearOverride(fd);
    });

  // Quita el bloque de HOY (plan_overrides.removed) — no de la plantilla.
  // Destructivo en el sentido de "este día deja de verse hasta que alguien
  // lo deshaga a mano desde Semana/Deshacer" — pide confirmación antes.
  const removeToday = () =>
    run(() => {
      const fd = new FormData();
      fd.set("date", date);
      fd.set("blockId", blockId);
      return removeForDay(fd);
    });

  const header = (
    <div className="shrink-0">
      <div className="flex justify-center pt-[11px]">
        <span className="h-1 w-[38px] rounded-full bg-line-strong" />
      </div>
      <div className="px-[18px] pt-4">
        <button type="button" onClick={() => setOpen(false)} className="focus-ring text-[14px] text-ink-muted">
          Cancelar
        </button>
      </div>
      <div className="px-[18px] pt-2">
        <div className="font-display text-[17px] font-bold leading-snug text-ink">{text}</div>
        <div className="mt-1 text-[13px] tabular-nums text-ink-dim">
          {startTime}
          {isSkipped && " · saltado"}
          {check?.status === "done" && !isSkipped && " · hecho"}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        title="Más acciones"
        className={
          triggerClassName ??
          `focus-ring flex h-11 w-11 shrink-0 items-center justify-center rounded-ui border text-[15px] ${
            isSkipped ? "border-danger/40 bg-danger/12 text-danger" : "border-line text-ink-dim"
          }`
        }
      >
        ⋯
      </button>
      <BottomSheetModal
        open={open}
        onOpenChange={setOpen}
        title={text}
        header={header}
        widthClassName="md:max-w-md"
        returnFocusRef={triggerRef}
      >
            <div className="flex flex-col gap-3 px-[18px] pb-2 pt-4">
              <a
                href={`/dashboard/plan/bloque/${blockId}`}
                className="flex min-h-11 items-center justify-center rounded-ui border border-line text-[13px] font-medium text-ink-muted"
              >
                Abrir página del bloque →
              </a>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Nota de hoy — ¿qué hiciste de verdad?
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={loadingCheck ? "Cargando…" : "ej: 500 saltos, medité 5 min en vez de 20…"}
                  rows={2}
                  className="focus-ring min-h-[64px] rounded-ui border border-line bg-canvas px-3 py-2 text-[15px] text-ink placeholder:text-ink-dim"
                />
                <button
                  type="button"
                  disabled={pending}
                  onClick={saveNote}
                  className="flex min-h-11 items-center justify-center rounded-ui border border-accent/40 bg-accent-soft text-[13px] font-medium text-ink disabled:opacity-50"
                >
                  Guardar nota
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Texto de hoy (no toca la plantilla)
                </label>
                <input
                  value={overrideText}
                  onChange={(e) => setOverrideText(e.target.value)}
                  className="focus-ring min-h-11 rounded-ui border border-line bg-canvas px-3 text-[15px] text-ink"
                />
                <div className="grid grid-cols-2 gap-[7px]">
                  <button
                    type="button"
                    disabled={pending || !overrideText.trim() || overrideText.trim() === text}
                    onClick={saveOverrideText}
                    className="flex min-h-11 items-center justify-center rounded-ui border border-accent/40 bg-accent-soft text-[13px] font-medium text-ink disabled:opacity-50"
                  >
                    Guardar
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={restoreOriginalText}
                    className="flex min-h-11 items-center justify-center rounded-ui border border-line text-[13px] font-medium text-ink-muted disabled:opacity-50"
                  >
                    Restaurar original
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                  Agregar solo hoy (extra, no permanente)
                </label>
                <input
                  value={extraTitle}
                  onChange={(e) => setExtraTitle(e.target.value)}
                  placeholder="ej: Llamar al banco…"
                  className="focus-ring min-h-11 rounded-ui border border-line bg-canvas px-3 text-[15px] text-ink placeholder:text-ink-dim"
                />
                <div className="flex items-center gap-1.5">
                  <input
                    type="time"
                    value={extraStart}
                    onChange={(e) => onExtraStartChange(e.target.value)}
                    className="focus-ring min-h-11 flex-1 rounded-ui border border-line bg-canvas px-2 text-[13px] text-ink"
                  />
                  <span className="text-[12px] text-ink-dim">a</span>
                  <input
                    type="time"
                    value={extraEnd}
                    onChange={(e) => setExtraEnd(e.target.value)}
                    className="focus-ring min-h-11 flex-1 rounded-ui border border-line bg-canvas px-2 text-[13px] text-ink"
                  />
                </div>
                <button
                  type="button"
                  disabled={pending || !extraTitle.trim()}
                  onClick={addExtra}
                  className="flex min-h-11 items-center justify-center rounded-ui border border-accent/40 bg-accent-soft text-[13px] font-medium text-ink disabled:opacity-50"
                >
                  + Agregar extra de hoy
                </button>
              </div>

              <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Atrasar hoy
              </div>
              <div className="grid grid-cols-3 gap-[7px]">
                {[30, 60, 120].map((min) => (
                  <button
                    key={min}
                    type="button"
                    disabled={pending}
                    onClick={() => postpone(min)}
                    className="flex min-h-11 items-center justify-center rounded-ui border border-line bg-surface text-[13px] font-medium text-ink-muted transition-colors duration-120 disabled:opacity-50"
                  >
                    +{min < 60 ? `${min} min` : `${min / 60}h`}
                  </button>
                ))}
              </div>
              <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
                Cambiar horario
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="time"
                  value={scheduleStart}
                  onChange={(e) => setScheduleStart(e.target.value)}
                  className="focus-ring min-h-11 flex-1 rounded-ui border border-line bg-canvas px-2 text-[13px] text-ink"
                />
                <span className="text-[12px] text-ink-dim">a</span>
                <input
                  type="time"
                  value={scheduleEnd}
                  onChange={(e) => setScheduleEnd(e.target.value)}
                  className="focus-ring min-h-11 flex-1 rounded-ui border border-line bg-canvas px-2 text-[13px] text-ink"
                />
              </div>
              <div className="grid grid-cols-1 gap-[7px]">
                <button
                  type="button"
                  disabled={pending || !scheduleStart || !scheduleEnd}
                  onClick={() => changeSchedule("today")}
                  className="flex min-h-11 items-center justify-center rounded-ui border border-line bg-surface text-[13px] font-medium text-ink-muted disabled:opacity-50"
                >
                  Solo hoy
                </button>
                <button
                  type="button"
                  disabled={pending || !scheduleStart || !scheduleEnd}
                  onClick={() => changeSchedule("weekday")}
                  className="flex min-h-11 items-center justify-center rounded-ui border border-line bg-surface text-[13px] font-medium text-ink-muted disabled:opacity-50"
                >
                  Todos los {weekdayLabel}
                </button>
                <button
                  type="button"
                  disabled={pending || !scheduleStart || !scheduleEnd}
                  onClick={() => changeSchedule("all")}
                  className="flex min-h-11 items-center justify-center rounded-ui border border-line bg-surface text-[13px] font-medium text-ink-muted disabled:opacity-50"
                >
                  Todos los días
                </button>
              </div>
              <div className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Mover</div>
              <div className="grid grid-cols-2 gap-[7px]">
                <button
                  type="button"
                  disabled={pending}
                  onClick={toTomorrow}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-ui border border-accent/40 bg-accent-soft text-[13px] font-medium text-ink disabled:opacity-50"
                >
                  → Mañana
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setShowDatePicker((v) => !v)}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-ui border border-accent/40 bg-accent-soft text-[13px] font-medium text-ink disabled:opacity-50"
                >
                  📅 Elegir fecha
                </button>
              </div>
              {showDatePicker && (
                <div className="flex gap-1.5">
                  <input
                    type="date"
                    value={targetDate}
                    min={date}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="focus-ring min-h-11 flex-1 rounded-ui border border-line bg-canvas px-3 text-[14px] text-ink"
                  />
                  <button
                    type="button"
                    disabled={pending || !targetDate}
                    onClick={toChosenDate}
                    className="flex min-h-11 items-center justify-center rounded-ui border border-accent/40 bg-accent-soft px-3 text-[13px] font-medium text-ink disabled:opacity-50"
                  >
                    Mover
                  </button>
                </div>
              )}
              <button
                type="button"
                disabled={pending}
                onClick={toEndOfQueue}
                className="flex min-h-11 items-center justify-center gap-2 rounded-ui border border-line text-[13px] font-medium text-ink-muted disabled:opacity-50"
              >
                ⇥ Al final de la cola
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={toggleSkip}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-ui border text-[13px] font-medium disabled:opacity-50 ${
                  isSkipped ? "border-danger/40 bg-danger/12 text-danger" : "border-line text-ink-dim"
                }`}
              >
                {isSkipped ? "Quitar salto" : "✗ Saltar este bloque"}
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={togglePideMotivo}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-ui border text-[13px] font-medium disabled:opacity-50 ${
                  pideMotivo ? "border-accent/40 bg-accent-soft text-ink" : "border-line text-ink-dim"
                }`}
              >
                {pideMotivo ? "✓ Pide motivo si no lo hago" : "Pedir motivo si no lo hago"}
              </button>

              <button
                type="button"
                disabled={pending}
                onClick={toggleMarcaSecundarios}
                className={`flex min-h-11 items-center justify-center gap-2 rounded-ui border text-[13px] font-medium disabled:opacity-50 ${
                  marcaSecundarios ? "border-accent/40 bg-accent-soft text-ink" : "border-line text-ink-dim"
                }`}
              >
                {marcaSecundarios ? "✓ Al completar, marcar sus secundarios" : "Al completar, marcar sus secundarios"}
              </button>

              {confirmRemoveToday ? (
                <div className="flex flex-col gap-1.5 rounded-ui border border-danger/40 bg-danger/12 p-2">
                  <span className="text-[12px] text-danger">¿Quitar «{text}» de hoy? No se puede deshacer.</span>
                  <div className="grid grid-cols-2 gap-[7px]">
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveToday(false)}
                      className="flex min-h-11 items-center justify-center rounded-ui border border-line text-[13px] text-ink-muted"
                    >
                      Conservar
                    </button>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={removeToday}
                      className="flex min-h-11 items-center justify-center rounded-ui bg-danger text-[13px] font-medium text-white disabled:opacity-50"
                    >
                      Quitar
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => setConfirmRemoveToday(true)}
                  className="flex min-h-11 items-center justify-center gap-2 rounded-ui border border-line text-[13px] font-medium text-ink-dim disabled:opacity-50"
                >
                  Quitar hoy
                </button>
              )}
            </div>
      </BottomSheetModal>
    </>
  );
}
