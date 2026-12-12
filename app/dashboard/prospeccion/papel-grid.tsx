"use client";

import { useMemo, useState } from "react";
import { useToast } from "@/components/ui/toast";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { BottomSheetModal } from "../compact-modal-card";
import { Input, Button, cx } from "@/components/ui";
import { premioAlcanzado } from "@/lib/prospeccion/compute";
import type { Visit } from "@/lib/prospeccion/compute";
import { saveVisitRow, deleteVisitById, setDayZona as setDayZonaAction, saveDailyIncomePlain, getPapelGridBundle } from "./actions";
import { toggleLogToday } from "../habitos/actions";
import { pickPremioLevelUpMessage, pickNoMilestoneMessage } from "@/lib/plan/praise";

const NO_GOAL = 100;

type Resultado = "si" | "seg" | "no" | null;

type RowState = {
  id: string | null;
  negocio: string;
  direccionDueno: string;
  hable: boolean;
  preguntoMolestia: boolean;
  ofreciServicio: boolean;
  resultado: Resultado;
  auditoria: boolean;
  proximoPaso: string;
  proximoPasoFecha: string;
  expanded: boolean;
};

function emptyRow(): RowState {
  return {
    id: null,
    negocio: "",
    direccionDueno: "",
    hable: false,
    preguntoMolestia: false,
    ofreciServicio: false,
    resultado: null,
    auditoria: false,
    proximoPaso: "",
    proximoPasoFecha: "",
    expanded: false,
  };
}

function rowFromVisit(v: Visit): RowState {
  return {
    id: v.id,
    negocio: v.negocio,
    direccionDueno: v.direccionDueno ?? "",
    hable: v.hable,
    preguntoMolestia: v.preguntoMolestia,
    ofreciServicio: v.ofreciServicio,
    resultado: (v.resultado as Resultado) ?? null,
    auditoria: v.auditoria,
    proximoPaso: v.proximoPaso ?? "",
    proximoPasoFecha: v.proximoPasoFecha ?? "",
    expanded: !!(v.proximoPaso || v.proximoPasoFecha),
  };
}

function isRowEmpty(r: RowState): boolean {
  return (
    !r.negocio.trim() &&
    !r.direccionDueno.trim() &&
    !r.hable &&
    !r.preguntoMolestia &&
    !r.ofreciServicio &&
    !r.resultado &&
    !r.auditoria &&
    !r.proximoPaso.trim() &&
    !r.proximoPasoFecha
  );
}

function mostCommonZona(visits: Visit[]): string {
  const counts = new Map<string, number>();
  for (const v of visits) {
    if (!v.zona) continue;
    counts.set(v.zona, (counts.get(v.zona) ?? 0) + 1);
  }
  let best = "";
  let bestCount = 0;
  for (const [zona, count] of counts) {
    if (count > bestCount) {
      best = zona;
      bestCount = count;
    }
  }
  return best;
}

function Chip({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "flex min-h-8 shrink-0 items-center justify-center rounded-ui border px-2 text-[10.5px] font-medium transition-colors duration-120",
        active ? "border-success/40 bg-success/12 text-success" : "border-line text-ink-dim hover:text-ink",
      )}
    >
      {label}
    </button>
  );
}

export type PapelMetrics = {
  visitados: number;
  pregunte: number;
  ofreci: number;
  no: number;
  premio: number | null;
  ingreso: number;
};

// El modo "Pasar del papel" en sí — renglones numerados 1..metaDiaria,
// calcado de la hoja de contactos de la calle. Cada chip/botón guarda
// solo (al tocar o al salir del campo, ver persistRow) — sin botón
// "Guardar" por renglón, sin modal intermedio. Estado 100% local
// mientras se edita: las Server Actions que llama (saveVisitRow,
// deleteVisitById, setDayZona, saveDailyIncomePlain) NO revalidan la
// ruta a propósito — este componente es su propia fuente de verdad
// mientras está montado, para no perder el foco de un campo a mitad de
// escritura por un refresh del servidor.
export function PapelGrid({
  date,
  metaDiaria,
  premios,
  minimoIngreso,
  initialVisits,
  initialIncome,
  totalNoBeforeToday,
  onMetricsChange,
}: {
  date: string;
  metaDiaria: number;
  premios: number[];
  minimoIngreso: number;
  initialVisits: Visit[];
  initialIncome: { monto: number; origen: string | null } | null;
  totalNoBeforeToday: number;
  onMetricsChange?: (metrics: PapelMetrics) => void;
}) {
  const toast = useToast();
  const rowCount = Math.max(metaDiaria, initialVisits.length);
  const [rows, setRows] = useState<RowState[]>(() => {
    const out: RowState[] = [];
    for (let i = 0; i < rowCount; i++) out.push(initialVisits[i] ? rowFromVisit(initialVisits[i]) : emptyRow());
    return out;
  });
  const [dayZona, setDayZonaState] = useState(() => mostCommonZona(initialVisits));
  const [income, setIncome] = useState({ monto: initialIncome?.monto ?? 0, origen: initialIncome?.origen ?? "" });

  const metrics = useMemo(() => {
    const visitados = rows.filter((r) => r.hable).length;
    const pregunte = rows.filter((r) => r.preguntoMolestia).length;
    const ofreci = rows.filter((r) => r.ofreciServicio).length;
    const no = rows.filter((r) => r.resultado === "no").length;
    const premio = premioAlcanzado(visitados, premios);
    const result: PapelMetrics = { visitados, pregunte, ofreci, no, premio, ingreso: income.monto };
    return result;
  }, [rows, premios, income.monto]);

  useMemo(() => {
    onMetricsChange?.(metrics);
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics]);

  async function persistRow(index: number, patch: Partial<RowState>) {
    const merged = { ...rows[index], ...patch };
    setRows((prev) => {
      const next = [...prev];
      next[index] = merged;
      return next;
    });

    if (isRowEmpty(merged)) {
      if (merged.id) {
        try {
          await deleteVisitById(merged.id);
          setRows((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], id: null };
            return next;
          });
        } catch {
          toast.show({ message: "No se pudo borrar el renglón.", tone: "error" });
        }
      }
      return;
    }

    try {
      const { id } = await saveVisitRow({
        id: merged.id ?? undefined,
        date,
        zona: dayZona.trim() || null,
        negocio: merged.negocio.trim(),
        direccionDueno: merged.direccionDueno.trim() || null,
        hable: merged.hable,
        preguntoMolestia: merged.preguntoMolestia,
        ofreciServicio: merged.ofreciServicio,
        resultado: merged.resultado,
        auditoria: merged.auditoria,
        proximoPaso: merged.proximoPaso.trim() || null,
        proximoPasoFecha: merged.proximoPasoFecha || null,
      });
      if (!merged.id) {
        setRows((prev) => {
          const next = [...prev];
          next[index] = { ...next[index], id };
          return next;
        });
      }
    } catch (err) {
      toast.show({ message: err instanceof Error ? err.message : "No se pudo guardar.", tone: "error" });
    }
  }

  async function persistDayZona(value: string) {
    setDayZonaState(value);
    try {
      await setDayZonaAction(date, value.trim() || null);
    } catch {
      toast.show({ message: "No se pudo guardar la zona.", tone: "error" });
    }
  }

  async function persistIncome(patch: Partial<typeof income>) {
    const merged = { ...income, ...patch };
    setIncome(merged);
    try {
      await saveDailyIncomePlain(date, merged.monto || 0, merged.origen.trim() || null);
    } catch {
      toast.show({ message: "No se pudo guardar el ingreso.", tone: "error" });
    }
  }

  const totalNoAcum = totalNoBeforeToday + metrics.no;

  return (
    <div className="flex flex-col gap-3 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          defaultValue={dayZona}
          onBlur={(e) => persistDayZona(e.target.value)}
          placeholder="Zona del día"
          aria-label="Zona del día"
          className="w-36"
        />
        <div className="flex items-center gap-1 text-[11px] text-ink-dim">
          <span className="font-semibold uppercase tracking-wide">Llegué a:</span>
          {premios.map((p) => (
            <span
              key={p}
              className={cx(
                "flex h-6 w-6 items-center justify-center rounded-full border text-[10.5px] font-semibold tabular-nums",
                metrics.premio === p
                  ? "border-accent bg-accent/15 text-accent-text"
                  : metrics.visitados >= p
                    ? "border-success/40 bg-success/10 text-success"
                    : "border-line text-ink-dim/60",
              )}
            >
              {p}
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 text-[10.5px]">
        <span className={cx("rounded-full border px-2 py-0.5", metrics.visitados >= 3 ? "border-success/40 bg-success/10 text-success" : "border-line text-ink-dim")}>
          Visitados {metrics.visitados} (mín. 3)
        </span>
        <span className={cx("rounded-full border px-2 py-0.5", metrics.pregunte >= 2 ? "border-success/40 bg-success/10 text-success" : "border-line text-ink-dim")}>
          Pregunté {metrics.pregunte} (mín. 2)
        </span>
        <span className={cx("rounded-full border px-2 py-0.5", metrics.ofreci >= 1 ? "border-success/40 bg-success/10 text-success" : "border-line text-ink-dim")}>
          Ofrecí {metrics.ofreci} (mín. 1)
        </span>
        <span className="rounded-full border border-accent-warm/30 bg-accent-warm/10 px-2 py-0.5 text-accent-warm">No {metrics.no}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        {rows.map((row, i) => (
          <div
            key={i}
            className="flex flex-col gap-1.5 rounded-ui border border-line bg-surface p-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-2"
          >
            <span className="w-5 shrink-0 text-center text-[11px] font-semibold tabular-nums text-ink-dim">{i + 1}</span>

            <input
              defaultValue={row.negocio}
              onBlur={(e) => persistRow(i, { negocio: e.target.value })}
              placeholder="Negocio"
              aria-label="Negocio"
              className="min-w-0 flex-1 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[13px] text-ink sm:w-40 sm:flex-none"
            />
            <input
              defaultValue={row.direccionDueno}
              onBlur={(e) => persistRow(i, { direccionDueno: e.target.value })}
              placeholder="Dirección/dueño"
              aria-label="Dirección o dueño"
              className="min-w-0 flex-1 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[12px] text-ink sm:w-36 sm:flex-none"
            />

            <div className="flex shrink-0 gap-1">
              {(["si", "seg", "no"] as const).map((v) => {
                const active = row.resultado === v;
                const label = v === "si" ? "Sí" : v === "seg" ? "Seg" : "No";
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => persistRow(i, { resultado: active ? null : v, expanded: !active && v === "seg" ? true : row.expanded })}
                    className={cx(
                      "flex min-h-8 items-center justify-center rounded-ui border px-2 text-[11px] font-medium",
                      active
                        ? v === "si"
                          ? "border-success/40 bg-success/12 text-success"
                          : v === "seg"
                            ? "border-accent-warm/40 bg-accent-warm/12 text-accent-warm"
                            : "border-danger/40 bg-danger/12 text-danger"
                        : "border-line text-ink-dim hover:text-ink",
                    )}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <Chip active={row.auditoria} label="Audit." onClick={() => persistRow(i, { auditoria: !row.auditoria })} />

            <div className="flex shrink-0 gap-1">
              <Chip active={row.hable} label="Hablé" onClick={() => persistRow(i, { hable: !row.hable })} />
              <Chip active={row.preguntoMolestia} label="Pregunté" onClick={() => persistRow(i, { preguntoMolestia: !row.preguntoMolestia })} />
              <Chip active={row.ofreciServicio} label="Ofrecí" onClick={() => persistRow(i, { ofreciServicio: !row.ofreciServicio })} />
            </div>

            <button
              type="button"
              onClick={() => setRows((prev) => { const next = [...prev]; next[i] = { ...next[i], expanded: !next[i].expanded }; return next; })}
              className="shrink-0 text-[11px] text-ink-dim hover:text-ink"
              aria-label="Próximo paso"
            >
              {row.expanded ? "▾ paso" : "▸ paso"}
            </button>

            {row.expanded && (
              <div className="flex w-full gap-1.5 sm:pl-7">
                <input
                  defaultValue={row.proximoPaso}
                  onBlur={(e) => persistRow(i, { proximoPaso: e.target.value })}
                  placeholder="Próximo paso"
                  aria-label="Próximo paso"
                  className="min-w-0 flex-1 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[12px] text-ink"
                />
                <input
                  type="date"
                  defaultValue={row.proximoPasoFecha}
                  onChange={(e) => persistRow(i, { proximoPasoFecha: e.target.value })}
                  aria-label="Fecha del próximo paso"
                  className="shrink-0 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[12px] text-ink"
                />
              </div>
            )}
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={() => setRows((prev) => [...prev, emptyRow()])}
        className="self-start text-[12px] text-ink-dim hover:text-ink"
      >
        + Otro renglón
      </button>

      <div className="rounded-ui-lg border border-line bg-surface-sunken p-3">
        <div className="mb-2 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.1em] text-ink-muted">
          <span>Ingreso del día</span>
          {income.monto >= minimoIngreso && income.monto > 0 && (
            <span className="rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-success">Mínimo cumplido</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            type="number"
            step="1000"
            min="0"
            defaultValue={income.monto || ""}
            onBlur={(e) => persistIncome({ monto: Number(e.target.value) || 0 })}
            placeholder="Monto"
            aria-label="Monto"
            className="w-32 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[13px] text-ink"
          />
          <input
            defaultValue={income.origen}
            onBlur={(e) => persistIncome({ origen: e.target.value })}
            placeholder="Origen"
            aria-label="Origen del ingreso"
            className="w-40 rounded-ui border border-line bg-canvas px-2 py-1.5 text-[13px] text-ink"
          />
        </div>
        <p className="mt-1.5 text-[11px] text-ink-dim">Mínimo {minimoIngreso.toLocaleString("es-CO")}.</p>
      </div>

      <div className="text-[11px] text-ink-dim">
        «No» acumulados: <span className="font-medium text-ink">{totalNoAcum}</span>/{NO_GOAL} hacia la meta antes del 1 de
        enero de 2027.
      </div>
    </div>
  );
}

// Envuelve PapelGrid en el mismo BottomSheetModal que el resto del
// dashboard. Con `activityId`: agrega el botón "Listo" que marca el
// sub-hábito hecho y cierra con el resumen + praise (secciones 2 y 3 del
// pedido). Sin `activityId` (ej. la tarjeta "Prospección" de Tu día,
// sección 4): solo "Cerrar", sin ritual de cierre — ahí no hay ningún
// hábito que marcar.
export function PapelGridModal({
  date,
  dateLabel,
  metaDiaria,
  premios,
  minimoIngreso,
  initialVisits,
  initialIncome,
  totalNoBeforeToday,
  yesterdayVisitados,
  open,
  onOpenChange,
  activityId,
  alreadyDone = false,
}: {
  date: string;
  dateLabel: string;
  metaDiaria: number;
  premios: number[];
  minimoIngreso: number;
  initialVisits: Visit[];
  initialIncome: { monto: number; origen: string | null } | null;
  totalNoBeforeToday: number;
  yesterdayVisitados: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activityId?: string;
  alreadyDone?: boolean;
}) {
  const toast = useToast();
  const [metrics, setMetrics] = useState<PapelMetrics>({
    visitados: 0,
    pregunte: 0,
    ofreci: 0,
    no: 0,
    premio: null,
    ingreso: initialIncome?.monto ?? 0,
  });
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);
  const [done, setDone] = useState(alreadyDone);
  const [summary, setSummary] = useState<{ message: string } | null>(null);

  const yesterdayPremio = premioAlcanzado(yesterdayVisitados, premios);

  async function finishDay() {
    if (!done && activityId) {
      const fd = new FormData();
      fd.set("activityId", activityId);
      fd.set("date", date);
      try {
        await toggleLogToday(fd);
        setDone(true);
      } catch {
        toast.show({ message: "No se pudo marcar hecho.", tone: "error" });
        return;
      }
    }

    const totalNoAfter = totalNoBeforeToday + metrics.no;
    const crossedTen = Math.floor(totalNoAfter / 10) > Math.floor(totalNoBeforeToday / 10);
    const leveledUp = (metrics.premio ?? 0) > (yesterdayPremio ?? 0);
    const message = leveledUp
      ? pickPremioLevelUpMessage()
      : crossedTen
        ? pickNoMilestoneMessage()
        : "Jornada de hoy registrada.";
    toast.show({ message, tone: "success" });
    setSummary({ message });
  }

  function handleListo() {
    if (metrics.visitados === 0 && metrics.pregunte === 0 && metrics.ofreci === 0 && metrics.no === 0) {
      setConfirmEmptyOpen(true);
      return;
    }
    finishDay();
  }

  return (
    <BottomSheetModal open={open} onOpenChange={onOpenChange} title={`Pasar del papel · ${dateLabel}`}>
      <PapelGrid
        date={date}
        metaDiaria={metaDiaria}
        premios={premios}
        minimoIngreso={minimoIngreso}
        initialVisits={initialVisits}
        initialIncome={initialIncome}
        totalNoBeforeToday={totalNoBeforeToday}
        onMetricsChange={setMetrics}
      />

      {summary && (
        <div className="mx-3.5 mb-3.5 flex flex-col gap-1.5 rounded-ui border border-accent/30 bg-accent-soft p-3 text-[12px] text-ink">
          <p className="font-medium">{summary.message}</p>
          <p>Premio: {metrics.premio ?? "ninguno"} · No de hoy: {metrics.no} · No acumulados: {totalNoBeforeToday + metrics.no}/100</p>
          <p>Ingreso: {metrics.ingreso.toLocaleString("es-CO")} {metrics.ingreso >= minimoIngreso ? "(mínimo cumplido)" : `(mínimo ${minimoIngreso.toLocaleString("es-CO")})`}</p>
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-line bg-surface px-3.5 py-3">
        {activityId && !summary ? (
          <>
            <ConfirmDialog
              open={confirmEmptyOpen}
              onOpenChange={setConfirmEmptyOpen}
              title="¿Hoy no saliste a contactar?"
              confirmLabel="Sí, marcar hecho igual"
              tone="neutral"
              action={async () => {
                setConfirmEmptyOpen(false);
                await finishDay();
              }}
            />
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cerrar
            </Button>
            <Button type="button" onClick={handleListo}>
              Listo
            </Button>
          </>
        ) : (
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
        )}
      </div>
    </BottomSheetModal>
  );
}

// Fila especial del sub-hábito "Pasar contactos del día" (activities.
// special_action='prospeccion_papel', ver habit-tree-dnd.tsx) — en vez de
// un ✓ normal, abre este modo. Carga los datos recién al tocarla (no hay
// por qué pedirlos si nunca se abre).
export function ProspeccionSubHabitButton({
  activityId,
  date,
  done,
}: {
  activityId: string;
  date: string;
  done: boolean;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [bundle, setBundle] = useState<Awaited<ReturnType<typeof getPapelGridBundle>> | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleOpen() {
    setOpen(true);
    if (bundle) return;
    setLoading(true);
    try {
      setBundle(await getPapelGridBundle(date));
    } catch {
      toast.show({ message: "No se pudo cargar Prospección.", tone: "error" });
      setOpen(false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="focus-ring flex min-w-0 flex-1 items-center gap-2 rounded-ui py-0.5 text-left transition-colors duration-120 hover:bg-surface-2"
      >
        <span
          className={cx(
            "flex h-4 w-4 shrink-0 items-center justify-center rounded-ui border text-[10px]",
            done ? "border-accent bg-accent text-white" : "border-line-strong text-transparent",
          )}
        >
          ✓
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] text-ink">🚪 Pasar contactos del día</span>
        {loading && <span className="shrink-0 text-[10px] text-ink-dim">Cargando…</span>}
      </button>
      {bundle && (
        <PapelGridModal
          date={date}
          dateLabel={date}
          metaDiaria={bundle.metaDiaria}
          premios={bundle.premios}
          minimoIngreso={bundle.minimoIngreso}
          initialVisits={bundle.visits}
          initialIncome={bundle.income}
          totalNoBeforeToday={bundle.totalNoBeforeToday}
          yesterdayVisitados={bundle.yesterdayVisitados}
          open={open}
          onOpenChange={setOpen}
          activityId={activityId}
          alreadyDone={done}
        />
      )}
    </>
  );
}
