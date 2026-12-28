"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { setPassword } from "./actions";
import s from "../../manillas.module.css";

export function Clave({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const password = String(f.get("password") ?? "");
    if (password !== String(f.get("again") ?? "")) return setError("Las dos contraseñas no son iguales.");
    setBusy(true);
    setError(null);
    try {
      const r = await setPassword({ token, password });
      if (!r.ok) {
        setError(r.error);
        setBusy(false);
        return;
      }
      const login = await signIn("credentials", { email: r.email, password, redirect: false });
      location.href = login?.error ? "/manillas/entrar" : "/dashboard/manillas";
    } catch {
      setError("No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>
        Contraseña nueva
        <input name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </label>
      <label>
        Escríbela otra vez
        <input name="again" type="password" required minLength={8} maxLength={72} autoComplete="new-password" />
      </label>
      <p className={s.note}>Mínimo 8 caracteres.</p>
      {error && <p className={s.error} role="alert">{error}</p>}
      <div className={s.bar}>
        <button className={s.go} disabled={busy}>{busy ? "Guardando…" : "Guardar y entrar"}</button>
      </div>
    </form>
  );
}
