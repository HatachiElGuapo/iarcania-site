import type { Metadata } from "next";
import { manillasFonts } from "@/components/manillas/font";
import { auth } from "@/lib/auth";
import { findInvite } from "@/lib/manillas/invites";
import { workshopUserId } from "@/lib/manillas/session";
import { getSellerShop, getShop } from "@/lib/manillas/shop";
import { Unirse } from "./unirse";
import s from "../../manillas.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Vende en la tienda",
  robots: { index: false },
  referrer: "no-referrer",
  manifest: null,
  appleWebApp: null,
};

export default async function UnirsePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const [invite, shop, session] = await Promise.all([findInvite(token), getShop(), auth()]);
  const userId = workshopUserId(session);
  const already = userId ? await getSellerShop(userId) : null;

  return (
    <main className={`${s.root} ${manillasFonts}`}>
      <div className={`${s.in} ${s.join}`}>
        {!invite || !shop ? (
          <>
            <h1>Este enlace ya no sirve</h1>
            <p className={s.sub}>Ya se usó o se venció. Pide uno nuevo a quien te invitó.</p>
          </>
        ) : already ? (
          <>
            <h1>Tu cuenta ya vende aquí</h1>
            <p className={s.sub}>Este enlace es para {invite.sellerName}: mándaselo para que lo abra en su celular.</p>
            <p className={s.sub}><a className={s.accent} href="/dashboard/manillas">Ir a mi taller</a></p>
          </>
        ) : (
          <>
            <h1>Hola, {invite.sellerName}</h1>
            <p className={s.sub}>
              Te invitaron a vender en {shop.brand}. Tendrás tu propio taller: tus diseños, tus pedidos y tus pagos,
              aparte de los demás.
            </p>
            <Unirse token={token} email={session?.user?.email ?? null} />
          </>
        )}
      </div>
    </main>
  );
}
