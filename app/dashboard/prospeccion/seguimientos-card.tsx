import type { Visit } from "@/lib/prospeccion/compute";

function fmtDayShort(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

// "Seg" (seguimiento) de Prospección con próximo_paso_fecha vencida —
// aparece en Pendientes del dashboard principal (ver RutinasPage) igual
// que los mínimos/secundarios de hábitos, para no tener que entrar a
// /dashboard/prospeccion todos los días solo a revisar esto.
export function ProspectSeguimientosCard({ seguimientos }: { seguimientos: Visit[] }) {
  if (seguimientos.length === 0) return null;

  return (
    <div className="rounded-ui-lg border border-accent-warm/25 bg-accent-warm/[0.04] px-3.5 py-3">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-accent-warm">
          Seguimientos de prospección
        </span>
        <a href="/dashboard/prospeccion" className="text-meta text-ink-dim hover:text-ink">
          Ver todo →
        </a>
      </div>
      <div className="flex flex-col gap-1">
        {seguimientos.map((v) => (
          <a
            key={v.id}
            href={`/dashboard/prospeccion?view=hoy&date=${v.date}`}
            className="flex items-center gap-2.5 rounded-ui px-1 py-1 text-meta hover:bg-surface-2"
          >
            <span className="shrink-0 tabular-nums text-ink-dim">
              {v.proximoPasoFecha ? fmtDayShort(v.proximoPasoFecha) : ""}
            </span>
            <span className="min-w-0 flex-1 truncate text-ink">{v.negocio}</span>
            {v.proximoPaso && <span className="shrink-0 truncate text-ink-dim">{v.proximoPaso}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}
