import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import { braceletInvites, braceletPasswordResets } from "@/lib/db/schema/manillas";
import { SELLER_ROLE } from "@/lib/auth.config";

/** En la base solo queda el hash: quien la lea no puede usar los enlaces. */
export const hashInvite = (token: string) => createHash("sha256").update(token).digest("hex");

/** La invitación si todavía sirve: sin usar y sin vencer. */
export async function findInvite(token: string) {
  const [invite] = await db
    .select()
    .from(braceletInvites)
    .where(
      and(
        eq(braceletInvites.tokenHash, hashInvite(token)),
        isNull(braceletInvites.usedAt),
        gt(braceletInvites.expiresAt, new Date()),
      ),
    )
    .limit(1);
  return invite ?? null;
}

/** El cambio de contraseña si todavía sirve, con el correo de la cuenta. Solo existe para cuentas de vendedor. */
export async function findReset(token: string) {
  const [reset] = await db
    .select({ id: braceletPasswordResets.id, userId: users.id, email: users.email })
    .from(braceletPasswordResets)
    .innerJoin(users, eq(users.id, braceletPasswordResets.userId))
    .where(
      and(
        eq(braceletPasswordResets.tokenHash, hashInvite(token)),
        isNull(braceletPasswordResets.usedAt),
        gt(braceletPasswordResets.expiresAt, new Date()),
        eq(users.role, SELLER_ROLE),
      ),
    )
    .limit(1);
  return reset ?? null;
}

/** Qué está mal en una contraseña nueva, o null si sirve. bcrypt solo mira los primeros 72 bytes. */
export function passwordError(password: string): string | null {
  if (password.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (Buffer.byteLength(password) > 72) return "La contraseña es muy larga.";
  return null;
}
