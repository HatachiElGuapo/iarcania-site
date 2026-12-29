import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { isBooksHost } from "@/lib/libreria/host";
import { bookstoreUserId, isLibrarian } from "@/lib/libreria/session";
import { Entrar } from "./entrar";
import s from "../libreria.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Administrar la librería",
  robots: { index: false },
  manifest: null,
  appleWebApp: null,
};

export default async function EntrarPage() {
  const session = await auth();
  // La misma regla del middleware: en la dirección pública solo vale la sesión de la librería.
  const canManage = isBooksHost((await headers()).get("host")) ? isLibrarian(session) : !!bookstoreUserId(session);
  if (canManage) redirect("/dashboard/libreria");
  return (
    <div className={s.root}>
      {/* eslint-disable-next-line @next/next/no-page-custom-font -- solo la librería usa estas letras */}
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600&family=Instrument+Serif&display=swap" />
      <main className={s.login}>
        <h1>Administrar la librería</h1>
        <p>Entra con el correo y la contraseña de tu panel.</p>
        <Entrar />
        <p className={s.small}>Para comprar no hace falta cuenta. <a href="/libreria">Ver la librería</a></p>
      </main>
    </div>
  );
}
