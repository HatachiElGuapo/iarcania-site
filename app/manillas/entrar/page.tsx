import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import { manillasFonts } from "@/components/manillas/font";
import { auth } from "@/lib/auth";
import { isStoreHost } from "@/lib/manillas/host";
import { opensPublicWorkshop, workshopUserId } from "@/lib/manillas/session";
import { getShop } from "@/lib/manillas/shop";
import { Entrar } from "./entrar";
import s from "../manillas.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Entrar al taller",
  robots: { index: false },
  manifest: null,
  appleWebApp: null,
};

export default async function EntrarPage() {
  const session = await auth();
  // La misma regla del middleware, para no dar vueltas entre la entrada y el taller.
  if (isStoreHost((await headers()).get("host")) ? opensPublicWorkshop(session) : workshopUserId(session)) redirect("/dashboard/manillas");
  const whatsapp = (await getShop())?.whatsapp;
  const ask = encodeURIComponent("Hola, olvidé la contraseña de mi taller de manillas. ¿Me mandas un enlace para poner una nueva?");
  return (
    <main className={`${s.root} ${manillasFonts}`}>
      <div className={`${s.in} ${s.join}`}>
        <h1>Entrar a mi taller</h1>
        <p className={s.sub}>Para quienes venden en la tienda. Si usas el panel de IArcanIA, es el mismo correo y la misma contraseña.</p>
        <Entrar />
        <h3 className={s.pay}>¿Olvidaste tu contraseña?</h3>
        <p className={s.sub}>
          {whatsapp ? (
            <a className={s.accent} href={`https://wa.me/${whatsapp}?text=${ask}`} target="_blank" rel="noopener">Pide un enlace por WhatsApp</a>
          ) : (
            "Pídele un enlace"
          )}{" "}
          a quien administra la tienda y pones una nueva.
        </p>
        <p className={s.sub}>Para abrir un taller necesitas una invitación. Para comprar no hace falta cuenta.</p>
        <p className={s.sub}><Link className={s.accent} href="/manillas">Ver la tienda</Link></p>
      </div>
    </main>
  );
}
