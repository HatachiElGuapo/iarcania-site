"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { SELLER_ROLE } from "@/lib/auth.config";
import { db } from "@/lib/db/client";
import { users } from "@/lib/db/schema/auth";
import { braceletBeads, braceletInvites, braceletShop } from "@/lib/db/schema/manillas";
import { storeSlugs } from "@/lib/manillas/host";
import { workshopUserId } from "@/lib/manillas/session";
import { findInvite, passwordError } from "@/lib/manillas/invites";
import { STARTER_BEADS } from "@/lib/manillas/motifs";
import { getSellerShop } from "@/lib/manillas/shop";

type JoinResult = { ok: true; email: string } | { ok: false; error: string };
const fail = (error: string): JoinResult => ({ ok: false, error });
const SPENT = "Este enlace ya se usó o se venció. Pide uno nuevo.";

/** Pública: sin una invitación vigente no crea nada. */
export async function joinShop(input: { token: string; email: string; password: string }): Promise<JoinResult> {
  const invite = await findInvite(String(input?.token ?? ""));
  if (!invite) return fail(SPENT);
  const session = await auth();
  const currentId = workshopUserId(session);
  if (currentId && (await getSellerShop(currentId))) return fail("Tu cuenta ya tiene su tienda.");

  const email = currentId ? (session?.user?.email ?? "") : String(input.email ?? "").trim().toLowerCase();
  let passwordHash = "";
  if (!currentId) {
    const password = String(input.password ?? "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return fail("Revisa tu correo.");
    const weak = passwordError(password);
    if (weak) return fail(weak);
    const [taken] = await db.select({ id: users.id }).from(users).where(eq(sql`lower(${users.email})`, email)).limit(1);
    if (taken) return fail("Ese correo ya tiene cuenta. Entra con ella y vuelve a abrir este enlace.");
    passwordHash = await bcrypt.hash(password, 10);
  }

  const joined = await db.transaction(async (tx) => {
    // Gastar la invitación primero: dos envíos a la vez no crean dos cuentas.
    const [used] = await tx
      .update(braceletInvites)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(braceletInvites.id, invite.id),
          isNull(braceletInvites.usedAt),
          gt(braceletInvites.expiresAt, new Date()),
        ),
      )
      .returning({ id: braceletInvites.id });
    if (!used) return false;
    let userId = currentId;
    if (!userId) {
      const [user] = await tx
        .insert(users)
        .values({ email, name: invite.sellerName, passwordHash, role: SELLER_ROLE })
        .returning({ id: users.id });
      userId = user.id;
    }
    const owner = userId;
    const slugs = storeSlugs(invite.sellerName, randomBytes(3).toString("hex"));
    const taken = await tx.select({ slug: braceletShop.slug }).from(braceletShop).where(inArray(braceletShop.slug, slugs));
    const slug = slugs.find((x) => !taken.some((u) => u.slug === x));
    await tx.insert(braceletShop).values({ userId: owner, sellerName: invite.sellerName, slug });
    await tx
      .insert(braceletBeads)
      .values(STARTER_BEADS.map((b, i) => ({ ...b, userId: owner, sortOrder: i })))
      .onConflictDoNothing();
    return true;
  });
  if (!joined) return fail(SPENT);
  revalidatePath("/dashboard/manillas");
  return { ok: true, email };
}
