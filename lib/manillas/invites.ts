import { createHash } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { braceletInvites } from "@/lib/db/schema/manillas";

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
