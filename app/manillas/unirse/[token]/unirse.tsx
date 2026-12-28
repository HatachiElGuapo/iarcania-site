"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { joinShop } from "./actions";
import s from "../../manillas.module.css";

/** Con sesión abierta (`email`) solo confirma; sin ella, crea la cuenta y entra. */
export function Unirse({ token, email }: { token: string; email: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const mail = String(f.get("email") ?? "");
    const password = String(f.get("password") ?? "");
    setBusy(true);
    setError(null);
    try {
      const r = await joinShop({ token, email: mail, password });
      if (!r.ok) {
        setError(r.error);
        setBusy(false);
        return;
      }
      if (!email) {
        const login = await signIn("credentials", { email: r.email, password, redirect: false });
        if (login?.error) {
          location.href = "/login";
          return;
        }
      }
      location.href = "/dashboard/manillas";
    } catch {
      setError("No se pudo completar. Revisa tu conexión e inténtalo de nuevo.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {email ? (
        <p>Vas a vender con la cuenta {email}.</p>
      ) : (
        <>
          <label>Tu correo<input name="email" type="email" required maxLength={120} autoComplete="email" /></label>
          <label>
            Crea una contraseña
            <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
          </label>
          <p className={s.note}>Mínimo 8 caracteres. Con ese correo y esa contraseña entras a tu taller.</p>
        </>
      )}
      {error && <p className={s.error} role="alert">{error}</p>}
      <div className={s.bar}>
        <button className={s.go} disabled={busy}>{busy ? "Entrando…" : email ? "Unirme" : "Crear mi cuenta"}</button>
      </div>
      {!email && (
        <p className={s.note}>
          ¿Ya tienes cuenta? <a className={s.accent} href="/login">Entra</a> y vuelve a abrir este enlace.
        </p>
      )}
    </form>
  );
}
