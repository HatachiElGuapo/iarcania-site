"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import s from "../manillas.module.css";

export function Entrar() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const r = await signIn("credentials", {
        email: String(f.get("email") ?? "").trim().toLowerCase(),
        password: String(f.get("password") ?? ""),
        redirect: false,
      });
      if (r && !r.error) {
        location.href = "/dashboard/manillas";
        return;
      }
      setError("Correo o contraseña incorrectos. Si fallaste varias veces, espera unos minutos.");
    } catch {
      setError("No se pudo entrar. Revisa tu conexión e inténtalo de nuevo.");
    }
    setBusy(false);
  }

  return (
    <form onSubmit={submit}>
      <label>Tu correo<input name="email" type="email" required maxLength={120} autoComplete="email" /></label>
      <label>Tu contraseña<input name="password" type="password" required maxLength={72} autoComplete="current-password" /></label>
      {error && <p className={s.error} role="alert">{error}</p>}
      <div className={s.bar}><button className={s.go} disabled={busy}>{busy ? "Entrando…" : "Entrar"}</button></div>
    </form>
  );
}
