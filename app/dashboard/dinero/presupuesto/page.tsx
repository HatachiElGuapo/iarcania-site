import { and, asc, eq, gte, lte } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { income, expenses, budgetCategories } from "@/lib/db/schema/dinero";
import { bills, billPayments } from "@/lib/db/schema/facturas";
import {
  Section,
  MetricCard,
  Progress,
  Badge,
  EmptyState,
  Labeled,
  Input,
  Select,
  Button,
  Stepper,
} from "@/components/ui";
import { todayISO, monthRangeISO, shiftMonthISO, currentYM, monthLabel } from "@/lib/date/bogota";
import { registerIncome } from "./actions";

const cop = (n: number) => "$" + Math.round(n).toLocaleString("es-CO");
const normalize = (s: string) => s.trim().toLowerCase();

type SemTone = "success" | "warm" | "danger";
function semaforo(spent: number, assigned: number): { tone: SemTone; label: string } {
  if (assigned <= 0) return spent > 0 ? { tone: "warm", label: "Sin meta" } : { tone: "success", label: "Sin meta" };
  const pct = spent / assigned;
  if (pct >= 1) return { tone: "danger", label: "Pasado" };
  if (pct >= 0.8) return { tone: "warm", label: "Al límite" };
  return { tone: "success", label: "En verde" };
}

export default async function PresupuestoPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const { month: monthParam } = await searchParams;
  const session = await auth();
  const userId = session!.user.id;
  const date = todayISO();
  const nowYM = currentYM();
  const { from, to, ym } = monthRangeISO(monthParam);

  const [monthIncome, monthExpenses, monthBillPayments, cats] = await Promise.all([
    db.select().from(income).where(and(eq(income.userId, userId), gte(income.date, from), lte(income.date, to))),
    db.select().from(expenses).where(and(eq(expenses.userId, userId), gte(expenses.date, from), lte(expenses.date, to))),
    db
      .select({ amount: billPayments.amount, category: bills.category })
      .from(billPayments)
      .innerJoin(bills, eq(billPayments.billId, bills.id))
      .where(
        and(
          eq(billPayments.userId, userId),
          gte(billPayments.paidDate, from),
          lte(billPayments.paidDate, to),
        ),
      ),
    db
      .select()
      .from(budgetCategories)
      .where(and(eq(budgetCategories.userId, userId), eq(budgetCategories.isActive, true)))
      .orderBy(asc(budgetCategories.priority)),
  ]);

  const ingresoMes = monthIncome.reduce((s, i) => s + i.amount, 0);
  const gastoFacturas = monthBillPayments.reduce((s, p) => s + p.amount, 0);
  const gastoMes = monthExpenses.reduce((s, e) => s + e.amount, 0) + gastoFacturas;
  const balance = ingresoMes - gastoMes;

  // Gasto real por categoría: expenses.category + bills.category (vía
  // bill_payments), ambos acotados al mes seleccionado — reemplaza
  // currentMonthSpent (que solo reflejaba ingresos repartidos, no gasto
  // real) como base del semáforo.
  const realSpentByCategory = new Map<string, number>();
  for (const e of monthExpenses) {
    const key = normalize(e.category);
    realSpentByCategory.set(key, (realSpentByCategory.get(key) ?? 0) + e.amount);
  }
  for (const p of monthBillPayments) {
    if (!p.category) continue;
    const key = normalize(p.category);
    realSpentByCategory.set(key, (realSpentByCategory.get(key) ?? 0) + p.amount);
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center justify-between gap-3">
        <Stepper
          prevHref={`/dashboard/dinero/presupuesto?month=${shiftMonthISO(ym, -1)}`}
          nextHref={ym < nowYM ? `/dashboard/dinero/presupuesto?month=${shiftMonthISO(ym, 1)}` : undefined}
          label={monthLabel(ym)}
          current={ym === nowYM}
        />
      </div>

      <Section title="Resumen del mes">
        <div className="grid gap-2.5 sm:grid-cols-3">
          <MetricCard value={cop(ingresoMes)} label="Ingreso del mes" tone="primary" />
          <MetricCard value={cop(gastoMes)} label="Gasto del mes" tone="primary" />
          <MetricCard
            value={(balance < 0 ? "−" : "") + cop(Math.abs(balance))}
            label="Balance"
            tone={balance >= 0 ? "success" : "danger"}
          />
        </div>
      </Section>

      <Section title="Semáforo de categorías">
        {cats.length === 0 ? (
          <EmptyState icon="💰">
            El reparto de tus ingresos por prioridad. Todavía no has definido categorías de
            presupuesto.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-1.5">
            {cats.map((cat) => {
              const spent = realSpentByCategory.get(normalize(cat.name)) ?? 0;
              const s = semaforo(spent, cat.monthlyAmount);
              const pct = cat.monthlyAmount > 0 ? (spent / cat.monthlyAmount) * 100 : 0;
              return (
                <div
                  key={cat.id}
                  className="flex flex-col gap-2 rounded-ui border border-line bg-surface px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-body text-ink">{cat.name}</span>
                    <span className="text-meta tabular-nums text-ink-dim">
                      {cop(cat.monthlyAmount)}/mes
                    </span>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </div>

                  <Progress pct={pct} tone={s.tone} value={`${Math.round(pct)}%`} />

                  <span className="text-meta tabular-nums text-ink-dim">
                    {cop(spent)} gastado de {cop(cat.monthlyAmount)} asignado
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Section>

      <form
        action={registerIncome}
        className="flex flex-wrap items-end gap-3 rounded-ui-lg border border-dashed border-line p-4"
      >
        <Labeled label="Monto">
          <Input type="number" step="0.01" name="amount" required className="w-32" />
        </Labeled>
        <Labeled label="Fuente">
          <Select name="source" defaultValue="la_segunda">
            <option value="la_segunda">La Segunda</option>
            <option value="iarcania">IArcanIA</option>
            <option value="ayuda_familiar">Ayuda familiar</option>
            <option value="otro">Otro</option>
          </Select>
        </Labeled>
        <Labeled label="Descripción (opcional)">
          <Input name="description" className="w-56" />
        </Labeled>
        <Labeled label="Fecha">
          <Input type="date" name="date" defaultValue={date} className="w-40" />
        </Labeled>
        <Button type="submit" variant="secondary">
          + Registrar ingreso
        </Button>
      </form>
    </div>
  );
}
