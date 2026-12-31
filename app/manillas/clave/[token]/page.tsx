import type { Metadata } from "next";
import Link from "next/link";
import { manillasFonts } from "@/components/manillas/font";
import { findReset } from "@/lib/manillas/invites";
import { Clave } from "./clave";
import s from "../../manillas.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Contraseña nueva",
  robots: { index: false },
  referrer: "no-referrer",
  manifest: null,
  appleWebApp: null,
};

export default async function ClavePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const reset = await findReset(token);
  return (
    <main className={`${s.root} ${manillasFonts}`}>
      <div className={`${s.in} ${s.join}`}>
        {reset ? (
          <>
            <h1>Pon una contraseña nueva</h1>
            <p className={s.sub}>Para tu taller, con el correo {reset.email}.</p>
            <Clave token={token} />
          </>
        ) : (
          <>
            <h1>Este enlace ya no sirve</h1>
            <p className={s.sub}>Ya se usó o se venció. Pide uno nuevo a quien administra la tienda.</p>
            <p className={s.sub}><Link className={s.accent} href="/manillas/entrar">Entrar a mi taller</Link></p>
          </>
        )}
      </div>
    </main>
  );
}
