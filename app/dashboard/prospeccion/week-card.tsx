"use client";

import { useState } from "react";
import { useToast } from "@/components/ui/toast";
import { cx } from "@/components/ui";
import { PapelGridModal } from "./papel-grid";
import { getPapelGridBundle } from "./actions";
import type { Visit } from "@/lib/prospeccion/compute";

const DAY_LABEL = ["L", "M", "M", "J", "V", "S", "D"];
const NO_GOAL = 100;

function fmtDayShort(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function colorFor(premio: number | null) {
  if (premio == null) return "bg-line text-ink-dim";
  if (premio >= 10) return "bg-accent text-white";
  if (premio >= 5) return "bg-success text-white";
  if (premio >= 3) return "bg-accent-warm text-white";
  return "bg-success/40 text-ink";
}

// Tarjeta compacta "Prospección" de Tu día — 7 cuadritos lun-dom
// coloreados por el premio del día, "NO: x/100" y los "Seg" vencidos.
// Tocar un cuadrito abre el modo "Pasar del papel" de ese día (sin botón
// "Listo": acá no hay ningún sub-hábito que marcar, solo editar/revisar).
export function ProspeccionWeekCard({
  days,
  totalNo,
  seguimientos,
}: {
  days: { date: string; premio: number | null }[];
  totalNo: number;
  seguimientos: Visit[];
}) {
  const toast = useToast();
  const [openDate, setOpenDate] = useState<string | null>(null);
  const [bundles, setBundles] = useState<Record<string, Awaited<ReturnType<typeof getPapelGridBundle>>>>({});
  const [loading, setLoading] = useState(false);

  async function openDay(date: string) {
    setOpenDate(date);
    if (bundles[date]) return;
    setLoading(true);
    try {
      const data = await getPapelGridBundle(date);
      setBundles((b) => ({ ...b, [date]: data }));
    } catch {
      toast.show({ message: "No se pudo cargar Prospección.", tone: "error" });
      setOpenDate(null);
    } finally {
      setLoading(false);
    }
  }

  const current = openDate ? bundles[openDate] : null;

  return (
    <div className="rounded-ui-lg border border-line bg-surface p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">Prospección</span>
        <a href="/dashboard/prospeccion" className="text-meta text-ink-dim hover:text-ink">
          Ver todo →
        </a>
      </div>

      <div className="flex gap-1.5">
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            onClick={() => openDay(d.date)}
            className={cx(
              "flex h-9 flex-1 flex-col items-center justify-center rounded-ui text-[10.5px] font-semibold transition-opacity duration-120 hover:opacity-80",
              colorFor(d.premio),
            )}
          >
            <span>{DAY_LABEL[i]}</span>
            {d.premio != null && <span className="text-[9px] tabular-nums">{d.premio}</span>}
          </button>
        ))}
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-ink-dim">
        <span>
          «No» acumulados: <span className="font-medium text-ink">{totalNo}</span>/{NO_GOAL}
        </span>
        <a href="/dashboard/recursos#hojas-para-imprimir" className="text-ink-dim hover:text-ink">
          Imprimir hojas
        </a>
      </div>

      {seguimientos.length > 0 && (
        <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-accent-warm">Seguimientos vencidos</span>
          {seguimientos.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => openDay(v.date)}
              className="flex items-center gap-2 text-left text-meta hover:text-ink"
            >
              <span className="shrink-0 tabular-nums text-ink-dim">
                {v.proximoPasoFecha ? fmtDayShort(v.proximoPasoFecha) : ""}
              </span>
              <span className="min-w-0 flex-1 truncate text-ink">{v.negocio}</span>
            </button>
          ))}
        </div>
      )}

      {openDate && current && (
        <PapelGridModal
          date={openDate}
          dateLabel={fmtDayShort(openDate)}
          metaDiaria={current.metaDiaria}
          premios={current.premios}
          minimoIngreso={current.minimoIngreso}
          initialVisits={current.visits}
          initialIncome={current.income}
          totalNoBeforeToday={current.totalNoBeforeToday}
          yesterdayVisitados={current.yesterdayVisitados}
          open={!!openDate}
          onOpenChange={(v) => {
            if (!v) setOpenDate(null);
          }}
        />
      )}
      {openDate && loading && !current && <p className="mt-2 text-[11px] text-ink-dim">Cargando…</p>}
    </div>
  );
}
