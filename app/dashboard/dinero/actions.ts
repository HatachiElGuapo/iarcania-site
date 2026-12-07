"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { financialAccounts, expenses, income } from "@/lib/db/schema/dinero";

type Tx = Parameters<typeof db.transaction>[0] extends (tx: infer T) => unknown ? T : never;

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("No autenticado");
  return session.user.id;
}

export async function createAccount(formData: FormData) {
  const userId = await requireUserId();
  const name = String(formData.get("name") || "").trim();
  const icon = String(formData.get("icon") || "").trim() || null;
  const balance = formData.get("balance") ? Number(formData.get("balance")) : 0;

  if (!name) throw new Error("El nombre de la cuenta es obligatorio");

  await db.insert(financialAccounts).values({ userId, name, icon, balance });

  revalidatePath("/dashboard/dinero/cuentas");
}

// Un movimiento SIEMPRE crea una fila en expenses/income y, si viene con
// accountId, ajusta el saldo de esa cuenta en la misma transacción — mismo
// comportamiento que saveMovimiento() en el os.js original.
export async function recordMovement(formData: FormData) {
  const userId = await requireUserId();
  const kind = String(formData.get("kind") || "");
  const amount = Number(formData.get("amount"));
  const date = String(formData.get("date") || "");
  const description = String(formData.get("description") || "").trim() || null;
  const accountId = String(formData.get("accountId") || "") || null;

  if (!["gasto", "ingreso"].includes(kind)) throw new Error("Tipo inválido");
  if (!amount || amount <= 0) throw new Error("Monto inválido");

  await db.transaction(async (tx) => {
    if (accountId) {
      const [account] = await tx
        .select({ id: financialAccounts.id })
        .from(financialAccounts)
        .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)))
        .limit(1);
      if (!account) throw new Error("Cuenta no encontrada");
    }

    if (kind === "gasto") {
      const category = String(formData.get("category") || "otros");
      await tx
        .insert(expenses)
        .values({ userId, amount, category, description, date, accountId });
      if (accountId) {
        await tx
          .update(financialAccounts)
          .set({ balance: sql`${financialAccounts.balance} - ${amount}` })
          .where(eq(financialAccounts.id, accountId));
      }
    } else {
      const source = String(formData.get("source") || "otro");
      await tx
        .insert(income)
        .values({ userId, amount, source, description, date, accountId });
      if (accountId) {
        await tx
          .update(financialAccounts)
          .set({ balance: sql`${financialAccounts.balance} + ${amount}` })
          .where(eq(financialAccounts.id, accountId));
      }
    }
  });

  revalidatePath("/dashboard/dinero/cuentas");
  revalidatePath("/dashboard/dinero/gastos");
  revalidatePath("/dashboard/dinero/presupuesto");
}

// Revierte el efecto de un gasto/ingreso existente sobre el saldo de su
// cuenta (si tenía). Usado por update/delete para no duplicar la lógica de
// signo (gasto resta, ingreso suma) en ambos sentidos.
async function reverseExpenseBalance(
  tx: Tx,
  accountId: string | null,
  amount: number,
) {
  if (!accountId) return;
  await tx
    .update(financialAccounts)
    .set({ balance: sql`${financialAccounts.balance} + ${amount}` })
    .where(eq(financialAccounts.id, accountId));
}

async function applyExpenseBalance(
  tx: Tx,
  accountId: string | null,
  amount: number,
) {
  if (!accountId) return;
  await tx
    .update(financialAccounts)
    .set({ balance: sql`${financialAccounts.balance} - ${amount}` })
    .where(eq(financialAccounts.id, accountId));
}

async function reverseIncomeBalance(
  tx: Tx,
  accountId: string | null,
  amount: number,
) {
  if (!accountId) return;
  await tx
    .update(financialAccounts)
    .set({ balance: sql`${financialAccounts.balance} - ${amount}` })
    .where(eq(financialAccounts.id, accountId));
}

async function applyIncomeBalance(
  tx: Tx,
  accountId: string | null,
  amount: number,
) {
  if (!accountId) return;
  await tx
    .update(financialAccounts)
    .set({ balance: sql`${financialAccounts.balance} + ${amount}` })
    .where(eq(financialAccounts.id, accountId));
}

export async function updateExpense(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const amount = Number(formData.get("amount"));
  const category = String(formData.get("category") || "otros");
  const description = String(formData.get("description") || "").trim() || null;
  const date = String(formData.get("date") || "");
  const accountId = String(formData.get("accountId") || "") || null;

  if (!amount || amount <= 0) throw new Error("Monto inválido");
  if (!date) throw new Error("Fecha inválida");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
      .limit(1);
    if (!existing) throw new Error("Gasto no encontrado");

    if (accountId) {
      const [account] = await tx
        .select({ id: financialAccounts.id })
        .from(financialAccounts)
        .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)))
        .limit(1);
      if (!account) throw new Error("Cuenta no encontrada");
    }

    await reverseExpenseBalance(tx, existing.accountId, existing.amount);
    await applyExpenseBalance(tx, accountId, amount);

    await tx
      .update(expenses)
      .set({ amount, category, description, date, accountId })
      .where(eq(expenses.id, id));
  });

  revalidatePath("/dashboard/dinero/cuentas");
  revalidatePath("/dashboard/dinero/gastos");
  revalidatePath("/dashboard/dinero/presupuesto");
}

export async function updateIncome(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const amount = Number(formData.get("amount"));
  const source = String(formData.get("source") || "otro");
  const description = String(formData.get("description") || "").trim() || null;
  const date = String(formData.get("date") || "");
  const accountId = String(formData.get("accountId") || "") || null;

  if (!amount || amount <= 0) throw new Error("Monto inválido");
  if (!date) throw new Error("Fecha inválida");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(income)
      .where(and(eq(income.id, id), eq(income.userId, userId)))
      .limit(1);
    if (!existing) throw new Error("Ingreso no encontrado");

    if (accountId) {
      const [account] = await tx
        .select({ id: financialAccounts.id })
        .from(financialAccounts)
        .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)))
        .limit(1);
      if (!account) throw new Error("Cuenta no encontrada");
    }

    await reverseIncomeBalance(tx, existing.accountId, existing.amount);
    await applyIncomeBalance(tx, accountId, amount);

    await tx
      .update(income)
      .set({ amount, source, description, date, accountId })
      .where(eq(income.id, id));
  });

  revalidatePath("/dashboard/dinero/cuentas");
  revalidatePath("/dashboard/dinero/gastos");
  revalidatePath("/dashboard/dinero/presupuesto");
}

export async function deleteExpense(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, id), eq(expenses.userId, userId)))
      .limit(1);
    if (!existing) return;

    await reverseExpenseBalance(tx, existing.accountId, existing.amount);
    await tx.delete(expenses).where(eq(expenses.id, id));
  });

  revalidatePath("/dashboard/dinero/cuentas");
  revalidatePath("/dashboard/dinero/gastos");
  revalidatePath("/dashboard/dinero/presupuesto");
}

export async function deleteIncome(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(income)
      .where(and(eq(income.id, id), eq(income.userId, userId)))
      .limit(1);
    if (!existing) return;

    await reverseIncomeBalance(tx, existing.accountId, existing.amount);
    await tx.delete(income).where(eq(income.id, id));
  });

  revalidatePath("/dashboard/dinero/cuentas");
  revalidatePath("/dashboard/dinero/gastos");
  revalidatePath("/dashboard/dinero/presupuesto");
}
