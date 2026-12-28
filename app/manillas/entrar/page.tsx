import type { Metadata } from "next";
import { manillasFonts } from "@/components/manillas/font";
import { Entrar } from "./entrar";
import s from "../manillas.module.css";

export const metadata: Metadata = {
  title: "Entrar al taller",
  robots: { index: false },
  manifest: null,
  appleWebApp: null,
};

export default function EntrarPage() {
  return (
    <main className={`${s.root} ${manillasFonts}`}>
      <div className={`${s.in} ${s.join}`}>
        <h1>Entrar a mi taller</h1>
        <p className={s.sub}>Para quienes venden en la tienda.</p>
        <Entrar />
        <p className={s.sub}><a className={s.accent} href="/manillas">Ver la tienda</a></p>
      </div>
    </main>
  );
}
