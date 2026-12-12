import { auth } from "@/lib/auth";
import { todayISO, addDaysISO, mondayOfWeekISO } from "@/lib/date/bogota";
import {
  getVisitsForDate,
  getVisitsForRange,
  getIncomeForDate,
  getIncomeForRange,
  getProspectSettings,
  countTotalNo,
  createVisitsBulk,
  toggleVisitField,
  setVisitResultado,
  updateVisitDetails,
  deleteVisit,
  setDailyIncome,
  updateProspectSettings,
} from "./actions";
import { dayMetrics, weekDayTotals, weekTotals, premioAlcanzado, type Visit } from "@/lib/prospeccion/compute";
import { PageHeader, SectionHeader, Segmented, Stepper, MetricCard, Progress, Badge, EmptyState, Input, Textarea, Button, cx } from "@/components/ui";

const DAY_LABEL = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const NO_GOAL = 100;
const NO_GOAL_DEADLINE = "2027-01-01";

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
        <HoyView userId={userId} date={date} today={today} premios={premios} minimoIngreso={settings.minimoIngreso} />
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
}: {
  userId: string;
  date: string;
  today: string;
  premios: number[];
  minimoIngreso: number;
}) {
  const isToday = date === today;
  const [visits, income, totalNo] = await Promise.all([
    getVisitsForDate(userId, date),
    getIncomeForDate(userId, date),
    countTotalNo(userId),
  ]);
  const metrics = dayMetrics(visits);
  const premio = premioAlcanzado(metrics.visitados, premios);
  const noPct = Math.min(100, (totalNo / NO_GOAL) * 100);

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

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <MetricCard
          value={metrics.visitados}
          label="Visitados"
          hint="mínimo 3"
          tone={metrics.visitados >= 3 ? "success" : "primary"}
          pct={Math.min(100, (metrics.visitados / 3) * 100)}
        />
        <MetricCard
          value={metrics.pregunte}
          label="Pregunté"
          hint="mínimo 2"
          tone={metrics.pregunte >= 2 ? "success" : "primary"}
          pct={Math.min(100, (metrics.pregunte / 2) * 100)}
        />
        <MetricCard
          value={metrics.ofreci}
          label="Ofrecí"
          hint="mínimo 1"
          tone={metrics.ofreci >= 1 ? "success" : "primary"}
          pct={Math.min(100, metrics.ofreci * 100)}
        />
        <MetricCard value={metrics.no} label="No" hint="cada no me acerca al sí" tone="warm" />
      </div>

      <div className="rounded-ui-lg border border-line bg-surface p-3.5">
        <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Premio del día
        </div>
        <div className="flex items-center gap-1.5">
          {premios.map((p) => {
            const reached = metrics.visitados >= p;
            const isLast = p === premio;
            return (
              <div
                key={p}
                className={cx(
                  "flex flex-1 flex-col items-center gap-1 rounded-ui border px-2 py-2",
                  isLast
                    ? "border-accent bg-accent/12 text-accent-text"
                    : reached
                      ? "border-success/30 bg-success/10 text-success"
                      : "border-line text-ink-dim",
                )}
              >
                <span className="text-[13px] font-semibold tabular-nums">{p}</span>
                {isLast && <span className="text-[9px] uppercase tracking-wide">hoy</span>}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-ui-lg border border-line bg-surface p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            Ingreso del día
          </span>
          {income && income.monto >= minimoIngreso && <Badge tone="success">Mínimo cumplido</Badge>}
        </div>
        <form action={setDailyIncome} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="date" value={date} />
          <Input
            type="number"
            name="monto"
            step="1000"
            min="0"
            defaultValue={income?.monto ?? ""}
            placeholder="Monto"
            aria-label="Monto"
            className="w-32"
          />
          <Input name="origen" defaultValue={income?.origen ?? ""} placeholder="Origen" aria-label="Origen" className="w-40" />
          <Button type="submit" variant="secondary">
            Guardar
          </Button>
        </form>
        <p className="mt-1.5 text-[11px] text-ink-dim">Mínimo {fmtMoney(minimoIngreso)}.</p>
      </div>

      <div className="rounded-ui-lg border border-line bg-surface p-3.5">
        <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          <span>«No» acumulados</span>
          <span className="tabular-nums text-ink-dim">
            {totalNo}/{NO_GOAL}
          </span>
        </div>
        <Progress pct={noPct} tone="warm" />
        <p className="mt-1.5 text-[11px] text-ink-dim">Meta: {NO_GOAL} antes del 1 de enero de 2027.</p>
      </div>

      <AddVisitsPanel date={date} />

      <div className="flex flex-col gap-2">
        <div className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
          Negocios del día ({visits.length})
        </div>
        {visits.length === 0 ? (
          <EmptyState icon="🚪">Todavía no hay negocios cargados para este día.</EmptyState>
        ) : (
          <div className="flex flex-col gap-2">
            {visits.map((v) => (
              <VisitRow key={v.id} visit={v} />
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function ToggleCell({ visit, field, label }: { visit: Visit; field: "hable" | "preguntoMolestia" | "ofreciServicio" | "auditoria"; label: string }) {
  const active = Boolean(visit[field]);
  return (
    <form action={toggleVisitField}>
      <input type="hidden" name="id" value={visit.id} />
      <input type="hidden" name="field" value={field} />
      <input type="hidden" name="value" value={active ? "false" : "true"} />
      <button
        type="submit"
        className={cx(
          "flex min-h-9 w-full items-center justify-center rounded-ui border px-2 text-[11px] font-medium transition-colors duration-120",
          active ? "border-success/40 bg-success/12 text-success" : "border-line text-ink-dim hover:text-ink",
        )}
      >
        {label}
      </button>
    </form>
  );
}

function ResultadoButtons({ visit }: { visit: Visit }) {
  const options: { value: "si" | "seg" | "no"; label: string; tone: "success" | "warm" | "danger" }[] = [
    { value: "si", label: "Sí", tone: "success" },
    { value: "seg", label: "Seg", tone: "warm" },
    { value: "no", label: "No", tone: "danger" },
  ];
  return (
    <div className="flex gap-1">
      {options.map((o) => {
        const active = visit.resultado === o.value;
        return (
          <form key={o.value} action={setVisitResultado}>
            <input type="hidden" name="id" value={visit.id} />
            <input type="hidden" name="resultado" value={active ? "" : o.value} />
            <button
              type="submit"
              className={cx(
                "flex min-h-9 items-center justify-center rounded-ui border px-2.5 text-[11px] font-medium transition-colors duration-120",
                active
                  ? o.tone === "success"
                    ? "border-success/40 bg-success/12 text-success"
                    : o.tone === "warm"
                      ? "border-accent-warm/40 bg-accent-warm/12 text-accent-warm"
                      : "border-danger/40 bg-danger/12 text-danger"
                  : "border-line text-ink-dim hover:text-ink",
              )}
            >
              {o.label}
            </button>
          </form>
        );
      })}
    </div>
  );
}

function VisitRow({ visit }: { visit: Visit }) {
  return (
    <div className="flex flex-col gap-2 rounded-ui-lg border border-line bg-surface p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="break-words text-[14px] font-medium text-ink">{visit.negocio}</div>
          {visit.zona && <div className="text-[11px] text-ink-dim">{visit.zona}</div>}
        </div>
        <ResultadoButtons visit={visit} />
      </div>

      <div className="grid grid-cols-4 gap-1.5">
        <ToggleCell visit={visit} field="hable" label="Hablé" />
        <ToggleCell visit={visit} field="preguntoMolestia" label="Pregunté" />
        <ToggleCell visit={visit} field="ofreciServicio" label="Ofrecí" />
        <ToggleCell visit={visit} field="auditoria" label="Audit." />
      </div>

      {visit.proximoPaso && (
        <div className="text-[11px] text-ink-dim">
          Próximo paso: <span className="text-ink">{visit.proximoPaso}</span>
          {visit.proximoPasoFecha && ` · ${fmtDayShort(visit.proximoPasoFecha)}`}
        </div>
      )}

      <details>
        <summary className="cursor-pointer text-[11px] text-ink-dim hover:text-ink">Detalles</summary>
        <form action={updateVisitDetails} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={visit.id} />
          <Input name="direccionDueno" defaultValue={visit.direccionDueno ?? ""} placeholder="Dirección del dueño" aria-label="Dirección del dueño" />
          <div className="flex gap-2">
            <Input name="proximoPaso" defaultValue={visit.proximoPaso ?? ""} placeholder="Próximo paso" aria-label="Próximo paso" className="flex-1" />
            <Input type="date" name="proximoPasoFecha" defaultValue={visit.proximoPasoFecha ?? ""} aria-label="Fecha del próximo paso" />
          </div>
          <Textarea name="notas" defaultValue={visit.notas ?? ""} placeholder="Notas" rows={2} />
          <div className="flex gap-2">
            <Button type="submit" variant="secondary">
              Guardar
            </Button>
            <Button type="submit" variant="danger" formAction={deleteVisit}>
              Eliminar
            </Button>
          </div>
        </form>
      </details>
    </div>
  );
}

function AddVisitsPanel({ date }: { date: string }) {
  return (
    <details className="rounded-ui-lg border border-line bg-surface">
      <summary className="cursor-pointer px-3.5 py-3 text-[13px] font-medium text-ink">
        + Agregar negocios
      </summary>
      <form action={createVisitsBulk} className="flex flex-col gap-2 border-t border-line p-3.5">
        <input type="hidden" name="date" value={date} />
        <Input name="zona" placeholder="Zona (aplica a todos, opcional)" aria-label="Zona" />
        <Textarea
          name="negocios"
          placeholder={"Un negocio por línea. Para una zona distinta en esa línea: \"zona: negocio\"."}
          rows={6}
        />
        <Button type="submit">Agregar todos</Button>
      </form>
    </details>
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
