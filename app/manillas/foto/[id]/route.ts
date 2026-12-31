import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { braceletDesigns, braceletPhotos, braceletShop } from "@/lib/db/schema/manillas";
import { MAX_PHOTO_BYTES, isJpeg, photoPath } from "@/lib/manillas/piece-photo";
import { workshopUserId } from "@/lib/manillas/session";
import { getSellerShop, getShop } from "@/lib/manillas/shop";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
type Ctx = { params: Promise<{ id: string }> };
const fail = (error: string, status: number) => Response.json({ ok: false, error }, { status });

/** La ve cualquiera si la pieza está a la vista; si no, solo quien la vende. */
export async function GET(_req: Request, { params }: Ctx) {
  const { id } = await params;
  const missing = new Response("No encontrada", { status: 404 });
  if (!UUID.test(id)) return missing;
  const [row] = await db
    .select({ data: braceletPhotos.data, userId: braceletDesigns.userId, isPublished: braceletDesigns.isPublished, isOpen: braceletShop.isOpen })
    .from(braceletPhotos)
    .innerJoin(braceletDesigns, eq(braceletDesigns.id, braceletPhotos.designId))
    .innerJoin(braceletShop, eq(braceletShop.userId, braceletDesigns.userId))
    .where(eq(braceletPhotos.designId, id))
    .limit(1);
  if (!row) return missing;
  const isPublic = row.isPublished && row.isOpen && !!(await getShop())?.isOpen;
  if (!isPublic && workshopUserId(await auth()) !== row.userId) return missing;
  return new Response(new Uint8Array(row.data), {
    headers: {
      "content-type": "image/jpeg",
      "x-content-type-options": "nosniff",
      "cache-control": "private, max-age=86400", // cada foto nueva cambia su dirección (?v=)
    },
  });
}

/** Sube o cambia la foto de una pieza propia. El navegador la manda ya achicada y en JPEG. */
export async function POST(req: Request, { params }: Ctx) {
  const { id } = await params;
  const userId = workshopUserId(await auth());
  if (!userId || !(await getSellerShop(userId))) return fail("Tu sesión se cerró. Entra de nuevo.", 401);
  if (!UUID.test(id)) return fail("No encontré esa pieza.", 404);
  if (req.headers.get("content-type") !== "image/jpeg") return fail("Esa foto no se puede usar.", 415);
  if (Number(req.headers.get("content-length") ?? 0) > MAX_PHOTO_BYTES) return fail("La foto pesa demasiado.", 413);
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length > MAX_PHOTO_BYTES) return fail("La foto pesa demasiado.", 413);
  if (!isJpeg(data)) return fail("Esa foto no se puede usar.", 415);

  const saved = await db.transaction(async (tx) => {
    const [design] = await tx
      .update(braceletDesigns)
      .set({ photo: photoPath(id, Date.now()) })
      .where(and(eq(braceletDesigns.id, id), eq(braceletDesigns.userId, userId)))
      .returning({ id: braceletDesigns.id });
    if (!design) return false;
    await tx.insert(braceletPhotos).values({ designId: id, data }).onConflictDoUpdate({ target: braceletPhotos.designId, set: { data } });
    return true;
  });
  if (!saved) return fail("No encontré esa pieza.", 404);
  revalidatePath("/dashboard/manillas");
  revalidatePath("/manillas");
  return Response.json({ ok: true });
}
