"use server";

import bcrypt from "bcryptjs";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import { braceletPasswordResets } from "@/lib/db/schema/manillas";
import { findReset, passwordError } from "@/lib/manillas/invites";

const SPENT = "Este enlace ya se usó o se venció. Pide uno nuevo.";

/** Pública: sin un enlace vigente no cambia nada. */
export async function setPassword(input: {
  token: string;
  password: string;
}): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const reset = await findReset(String(input?.token ?? ""));
  if (!reset) return { ok: false, error: SPENT };
  const password = String(input.password ?? "");
  const weak = passwordError(password);
  if (weak) return { ok: false, error: weak };
  const passwordHash = await bcrypt.hash(password, 10);

  const done = await db.transaction(async (tx) => {
    // Gastar el enlace primero: dos envíos a la vez no lo usan dos veces.
    const [used] = await tx
      .update(braceletPasswordResets)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(braceletPasswordResets.id, reset.id),
          isNull(braceletPasswordResets.usedAt),
          gt(braceletPasswordResets.expiresAt, new Date()),
        ),
      )
      .returning({ id: braceletPasswordResets.id });
    if (!used) return false;
    await tx.update(users).set({ passwordHash }).where(eq(users.id, reset.userId));
    return true;
  });
  return done ? { ok: true, email: reset.email } : { ok: false, error: SPENT };
}
