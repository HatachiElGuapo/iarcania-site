"use server";

import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { personalDebts, debtPayments, financialAccounts } from "@/lib/db/schema/dinero";
import { todayISO } from "@/lib/date/bogota";

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) throw new Error("No autenticado");
  return session.user.id;
}

export async function createDebt(formData: FormData) {
  const userId = await requireUserId();
  const creditor = String(formData.get("creditor") || "").trim();
  const totalAmount = Number(formData.get("totalAmount"));
  const monthlyPaymentRaw = String(formData.get("monthlyPayment") || "").trim();
  const monthlyPayment = monthlyPaymentRaw ? Number(monthlyPaymentRaw) : null;
  const dueDate = String(formData.get("dueDate") || "") || null;
  const notes = String(formData.get("notes") || "").trim() || null;

  if (!creditor) throw new Error("El acreedor es obligatorio");
  if (!totalAmount || totalAmount <= 0) throw new Error("Monto total inválido");
  if (monthlyPayment !== null && (Number.isNaN(monthlyPayment) || monthlyPayment <= 0)) {
    throw new Error("Cuota mensual inválida");
  }

  await db.insert(personalDebts).values({
    userId,
    creditor,
    totalAmount,
    remainingAmount: totalAmount,
    monthlyPayment,
    dueDate,
    notes,
  });

  revalidatePath("/dashboard/dinero/deudas");
}

export async function updateDebt(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const creditor = String(formData.get("creditor") || "").trim();
  const totalAmount = Number(formData.get("totalAmount"));
  const monthlyPaymentRaw = String(formData.get("monthlyPayment") || "").trim();
  const monthlyPayment = monthlyPaymentRaw ? Number(monthlyPaymentRaw) : null;
  const dueDate = String(formData.get("dueDate") || "") || null;
  const notes = String(formData.get("notes") || "").trim() || null;

  if (!creditor) throw new Error("El acreedor es obligatorio");
  if (!totalAmount || totalAmount <= 0) throw new Error("Monto total inválido");
  if (monthlyPayment !== null && (Number.isNaN(monthlyPayment) || monthlyPayment <= 0)) {
    throw new Error("Cuota mensual inválida");
  }

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(personalDebts)
      .where(and(eq(personalDebts.id, id), eq(personalDebts.userId, userId)))
      .limit(1);
    if (!existing) throw new Error("Deuda no encontrada");

    const paidSoFar = existing.totalAmount - existing.remainingAmount;
    const remainingAmount = Math.min(Math.max(totalAmount - paidSoFar, 0), totalAmount);
    const status = remainingAmount <= 0 ? "paid" : "active";

    await tx
      .update(personalDebts)
      .set({ creditor, totalAmount, remainingAmount, monthlyPayment, dueDate, notes, status })
      .where(eq(personalDebts.id, id));
  });

  revalidatePath("/dashboard/dinero/deudas");
}

export async function markDebtPaid(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");

  await db
    .update(personalDebts)
    .set({ remainingAmount: 0, status: "paid" })
    .where(and(eq(personalDebts.id, id), eq(personalDebts.userId, userId)));

  revalidatePath("/dashboard/dinero/deudas");
}

export async function makePayment(formData: FormData) {
  const userId = await requireUserId();
  const debtId = String(formData.get("debtId") || "");
  const amount = Number(formData.get("amount"));
  const date = String(formData.get("date") || "") || todayISO();
  const accountId = String(formData.get("accountId") || "") || null;
  const note = String(formData.get("note") || "").trim() || null;

  if (!debtId) throw new Error("Falta la deuda");
  if (!amount || amount <= 0) throw new Error("Monto inválido");

  await db.transaction(async (tx) => {
    const [debt] = await tx
      .select()
      .from(personalDebts)
      .where(and(eq(personalDebts.id, debtId), eq(personalDebts.userId, userId)))
      .limit(1);
    if (!debt) throw new Error("Deuda no encontrada");

    if (accountId) {
      const [account] = await tx
        .select({ id: financialAccounts.id })
        .from(financialAccounts)
        .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)))
        .limit(1);
      if (!account) throw new Error("Cuenta no encontrada");
    }

    const next = debt.remainingAmount - amount;
    const remainingAmount = next <= 0 ? 0 : next;
    const status = next <= 0 ? "paid" : debt.status;

    await tx.insert(debtPayments).values({ debtId, userId, amount, date, accountId, note });

    await tx
      .update(personalDebts)
      .set({ remainingAmount, status })
      .where(eq(personalDebts.id, debtId));

    if (accountId) {
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} - ${amount}` })
        .where(eq(financialAccounts.id, accountId));
    }
  });

  revalidatePath("/dashboard/dinero/deudas");
  revalidatePath("/dashboard/dinero/cuentas");
}

export async function updateDebtPayment(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");
  const amount = Number(formData.get("amount"));
  const date = String(formData.get("date") || "");
  const accountId = String(formData.get("accountId") || "") || null;
  const note = String(formData.get("note") || "").trim() || null;

  if (!amount || amount <= 0) throw new Error("Monto inválido");
  if (!date) throw new Error("Fecha inválida");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(debtPayments)
      .where(and(eq(debtPayments.id, id), eq(debtPayments.userId, userId)))
      .limit(1);
    if (!existing) throw new Error("Abono no encontrado");

    const [debt] = await tx
      .select()
      .from(personalDebts)
      .where(eq(personalDebts.id, existing.debtId))
      .limit(1);
    if (!debt) throw new Error("Deuda no encontrada");

    if (accountId) {
      const [account] = await tx
        .select({ id: financialAccounts.id })
        .from(financialAccounts)
        .where(and(eq(financialAccounts.id, accountId), eq(financialAccounts.userId, userId)))
        .limit(1);
      if (!account) throw new Error("Cuenta no encontrada");
    }

    // Revierte el abono anterior y aplica el nuevo sobre remainingAmount.
    const reverted = debt.remainingAmount + existing.amount;
    const next = reverted - amount;
    const remainingAmount = Math.min(Math.max(next, 0), debt.totalAmount);
    const status = remainingAmount <= 0 ? "paid" : "active";

    await tx
      .update(personalDebts)
      .set({ remainingAmount, status })
      .where(eq(personalDebts.id, debt.id));

    if (existing.accountId) {
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} + ${existing.amount}` })
        .where(eq(financialAccounts.id, existing.accountId));
    }
    if (accountId) {
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} - ${amount}` })
        .where(eq(financialAccounts.id, accountId));
    }

    await tx
      .update(debtPayments)
      .set({ amount, date, accountId, note })
      .where(eq(debtPayments.id, id));
  });

  revalidatePath("/dashboard/dinero/deudas");
  revalidatePath("/dashboard/dinero/cuentas");
}

export async function deleteDebtPayment(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");

  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(debtPayments)
      .where(and(eq(debtPayments.id, id), eq(debtPayments.userId, userId)))
      .limit(1);
    if (!existing) return;

    const [debt] = await tx
      .select()
      .from(personalDebts)
      .where(eq(personalDebts.id, existing.debtId))
      .limit(1);
    if (debt) {
      const remainingAmount = Math.min(debt.remainingAmount + existing.amount, debt.totalAmount);
      const status = remainingAmount <= 0 ? "paid" : "active";
      await tx
        .update(personalDebts)
        .set({ remainingAmount, status })
        .where(eq(personalDebts.id, debt.id));
    }

    if (existing.accountId) {
      await tx
        .update(financialAccounts)
        .set({ balance: sql`${financialAccounts.balance} + ${existing.amount}` })
        .where(eq(financialAccounts.id, existing.accountId));
    }

    await tx.delete(debtPayments).where(eq(debtPayments.id, id));
  });

  revalidatePath("/dashboard/dinero/deudas");
  revalidatePath("/dashboard/dinero/cuentas");
}

export async function deleteDebt(formData: FormData) {
  const userId = await requireUserId();
  const id = String(formData.get("id") || "");

  await db
    .delete(personalDebts)
    .where(and(eq(personalDebts.id, id), eq(personalDebts.userId, userId)));

  revalidatePath("/dashboard/dinero/deudas");
}
