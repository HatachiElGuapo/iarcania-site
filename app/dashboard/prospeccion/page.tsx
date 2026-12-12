import { auth } from "@/lib/auth";
import { todayISO, addDaysISO, mondayOfWeekISO } from "@/lib/date/bogota";
import {
  getVisitsForDate,
  getVisitsForRange,
  getIncomeForDate,
  getIncomeForRange,
  getProspectSettings,
  countTotalNo,
  updateProspectSettings,
} from "./actions";
import { weekDayTotals, weekTotals, type Visit } from "@/lib/prospeccion/compute";
import { PageHeader, SectionHeader, Segmented, Stepper, MetricCard, Badge, Input, Button, cx } from "@/components/ui";
import { PapelGrid } from "./papel-grid";

const DAY_LABEL = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function fmtDayShort(iso: string) {
  return new Date(`${iso}T12:00:00-05:00`).toLocaleDateString("es-CO", {
    timeZone: "America/Bogota",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

function fmtMoney(n: number) {
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
}

export default async function ProspeccionPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>;
}) {
  const session = await auth();
  const userId = session!.user.id;
  const sp = await searchParams;
  const today = todayISO();
  const date = sp.date && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : today;
  const view = sp.view === "semana" ? "semana" : "hoy";

  const settings = await getProspectSettings(userId);
  const premios = [...settings.premios].sort((a, b) => a - b);

  return (
    <div className="flex flex-col gap-6 p-4 pb-28 md:p-8 md:pb-8">
      <PageHeader icon="🚪" title="Prospección" subtitle="Visitas puerta a puerta y seguimiento" />

      {/* Fija: la pregunta que guía cada conversación. */}
      <div className="rounded-ui-lg border border-accent/25 bg-accent-soft px-4 py-3">
        <p className="text-[14px] font-medium text-ink">
          ¿Qué es lo que más tiempo te quita o más te molesta en el negocio?
        </p>
        <p className="mt-1 text-[11px] text-ink-dim">Eso lo decide el dueño, no yo.</p>
      </div>

      <Segmented
        options={[
          { label: "Hoy", href: `/dashboard/prospeccion?view=hoy&date=${date}`, active: view === "hoy" },
          { label: "Semana", href: `/dashboard/prospeccion?view=semana&date=${date}`, active: view === "semana" },
        ]}
      />

      {view === "hoy" ? (
        <HoyView
          userId={userId}
          date={date}
          today={today}
          premios={premios}
          minimoIngreso={settings.minimoIngreso}
          metaDiaria={settings.metaDiaria}
        />
      ) : (
        <SemanaView userId={userId} date={date} premios={premios} metaDiaria={settings.metaDiaria} />
      )}

      <SettingsPanel metaDiaria={settings.metaDiaria} premios={premios} minimoIngreso={settings.minimoIngreso} />
    </div>
  );
}

async function HoyView({
  userId,
  date,
  today,
  premios,
  minimoIngreso,
  metaDiaria,
}: {
  userId: string;
  date: string;
  today: string;
  premios: number[];
  minimoIngreso: number;
  metaDiaria: number;
}) {
  const isToday = date === today;
  const [visits, income, totalNoAll] = await Promise.all([
    getVisitsForDate(userId, date),
    getIncomeForDate(userId, date),
    countTotalNo(userId),
  ]);
  // countTotalNo cuenta TODOS los días, incluido este — PapelGrid ya suma
  // en vivo los "no" de hoy sobre esta base, así que acá se restan los
  // que ya tenía guardados este mismo día para no contarlos dos veces.
  const totalNoBeforeToday = totalNoAll - visits.filter((v) => v.resultado === "no").length;

  return (
    <>
      <SectionHeader
        eyebrow={isToday ? "Hoy" : undefined}
        title={fmtDayShort(date)}
        action={
          <Stepper
            prevHref={`/dashboard/prospeccion?view=hoy&date=${addDaysISO(date, -1)}`}
            nextHref={`/dashboard/prospeccion?view=hoy&date=${addDaysISO(date, 1)}`}
            label={isToday ? "Hoy" : fmtDayShort(date)}
            current={isToday}
          />
        }
      />

      <div className="rounded-ui-lg border border-line bg-surface">
        <PapelGrid
          key={date}
          date={date}
          metaDiaria={metaDiaria}
          premios={premios}
          minimoIngreso={minimoIngreso}
          initialVisits={visits}
          initialIncome={income}
          totalNoBeforeToday={totalNoBeforeToday}
        />
      </div>
    </>
  );
}

async function SemanaView({
  userId,
  date,
  premios,
  metaDiaria,
}: {
  userId: string;
  date: string;
  premios: number[];
  metaDiaria: number;
}) {
  const monday = mondayOfWeekISO(date);
  const sunday = addDaysISO(monday, 6);
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(monday, i));

  const [allVisits, allIncome] = await Promise.all([
    getVisitsForRange(userId, monday, sunday),
    getIncomeForRange(userId, monday, sunday),
  ]);

  const visitsByDay = new Map<string, Visit[]>();
  for (const d of days) visitsByDay.set(d, allVisits.filter((v) => v.date === d));
  const dayTotals = days.map((d) => weekDayTotals(d, visitsByDay.get(d) ?? [], premios));
  const incomeTotal = allIncome.reduce((sum, i) => sum + i.monto, 0);
  const totals = weekTotals(allVisits, incomeTotal, metaDiaria, dayTotals, premios);

  return (
    <>
      <SectionHeader
        title={`Semana del ${fmtDayShort(monday)}`}
        action={
          <Stepper
            prevHref={`/dashboard/prospeccion?view=semana&date=${addDaysISO(monday, -7)}`}
            nextHref={`/dashboard/prospeccion?view=semana&date=${addDaysISO(monday, 7)}`}
            label="Semana"
          />
        }
      />

      <div className="flex flex-col gap-1.5">
        {dayTotals.map((d, i) => (
          <a
            key={d.date}
            href={`/dashboard/prospeccion?view=hoy&date=${d.date}`}
            className="flex items-center gap-3 rounded-ui border border-line bg-surface px-3 py-2.5 hover:border-line-strong"
          >
            <span className="w-10 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-ink-dim">
              {DAY_LABEL[i]}
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-ink-dim">
              {d.zonas.length > 0 ? d.zonas.join(", ") : "—"}
            </span>
            <span
              className={cx(
                "shrink-0 tabular-nums text-[13px] font-medium",
                d.visitados >= 3 ? "text-success" : "text-ink",
              )}
            >
              {d.visitados}
            </span>
            {d.premio != null ? <Badge tone="warm">🏆 {d.premio}</Badge> : <span className="shrink-0 text-[11px] text-ink-dim/60">—</span>}
          </a>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <MetricCard value={`${totals.visitados}/${totals.meta}`} label="Visitados/meta" />
        <MetricCard value={totals.meAtendieron} label="Me atendieron" />
        <MetricCard value={totals.auditorias} label="Auditorías" />
        <MetricCard value={totals.citas} label="Citas" hint="Sí con próximo paso" />
        <MetricCard value={totals.cerrados} label="Cerrados" />
        <MetricCard value={fmtMoney(totals.ingresos)} label="Ingresos" />
      </div>

      <div className="rounded-ui-lg border border-line bg-surface p-3.5">
        <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Días que llegaron a cada premio
        </div>
        <div className="flex flex-wrap gap-2">
          {premios.map((p) => (
            <Badge key={p} tone={totals.diasPorUmbral[p] > 0 ? "warm" : "neutral"}>
              🏆 {p} · {totals.diasPorUmbral[p]}/7
            </Badge>
          ))}
        </div>
      </div>
    </>
  );
}

function SettingsPanel({
  metaDiaria,
  premios,
  minimoIngreso,
}: {
  metaDiaria: number;
  premios: number[];
  minimoIngreso: number;
}) {
  return (
    <details className="rounded-ui-lg border border-line bg-surface">
      <summary className="cursor-pointer px-3.5 py-3 text-[12px] text-ink-dim hover:text-ink">
        Ajustes de meta y premios
      </summary>
      <form action={updateProspectSettings} className="flex flex-wrap items-end gap-2 border-t border-line p-3.5">
        <Input type="number" name="metaDiaria" defaultValue={metaDiaria} placeholder="Meta diaria" aria-label="Meta diaria" className="w-28" min="1" />
        <Input name="premios" defaultValue={premios.join(",")} placeholder="Premios (ej. 1,3,5,10)" aria-label="Premios" className="w-44" />
        <Input
          type="number"
          name="minimoIngreso"
          defaultValue={minimoIngreso}
          placeholder="Mínimo de ingreso"
          aria-label="Mínimo de ingreso"
          className="w-36"
          min="0"
        />
        <Button type="submit" variant="secondary">
          Guardar
        </Button>
      </form>
    </details>
  );
}
