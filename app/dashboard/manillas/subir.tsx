"use client";
/* eslint-disable @next/next/no-img-element -- vista previa de un archivo del celular */

import { useEffect, useRef, useState, useTransition } from "react";
import { Button, Input, Labeled, Select } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { addPhotoDesign } from "./actions";
import { shrink } from "./foto";

/** Subir una pieza ya hecha: foto, nombre y precio, sin dibujar el tejido. */
export function Subir() {
  const form = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { show } = useToast();

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
  }, [photo]);

  async function choose(file: File) {
    setError(null);
    try {
      const blob = await shrink(file);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("No pude abrir esa foto. Prueba con otra en JPG o PNG.");
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <form
      ref={form}
      className="grid gap-3 border-b border-line p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!photo) return setError("Primero escoge la foto.");
        const fd = new FormData(e.currentTarget);
        fd.set("photo", photo.blob, "foto.jpg");
        start(async () => {
          try {
            const r = await addPhotoDesign(fd);
            if (!r.ok) return setError(r.error);
            setError(null);
            setPhoto(null);
            form.current?.reset();
            show({ message: r.message ?? "Manilla subida." });
          } catch {
            setError("No se pudo subir. Revisa tu conexión e inténtalo de nuevo.");
          }
        });
      }}
    >
      <h3 className="text-[15px] font-medium text-ink">Subir una manilla</h3>
      <div className="flex flex-wrap items-center gap-3">
        {photo && <img src={photo.url} alt="La foto que escogiste" className="h-24 w-24 rounded-ui-sm object-cover" />}
        <input ref={input} type="file" accept="image/*" hidden aria-label="Foto de la manilla" onChange={(e) => e.target.files?.[0] && void choose(e.target.files[0])} />
        <Button type="button" variant={photo ? "secondary" : "primary"} disabled={pending} onClick={() => input.current?.click()}>
          {photo ? "Cambiar foto" : "Escoger foto"}
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2.5">
        <Labeled label="Nombre" className="min-w-[160px] flex-1">
          <Input name="name" maxLength={60} required className="w-full" />
        </Labeled>
        <Labeled label="Precio">
          <Input name="price" inputMode="decimal" placeholder="Por confirmar" className="w-[130px]" />
        </Labeled>
        <Labeled label="Qué es">
          <Select name="kind" defaultValue="manilla">
            <option value="manilla">Manilla</option>
            <option value="aretes">Par de aretes</option>
            <option value="arete">Un solo arete</option>
          </Select>
        </Labeled>
      </div>
      <Labeled label="Descripción (opcional)">
        <Input name="description" maxLength={200} className="w-full" />
      </Labeled>
      <label className="flex items-center gap-2 text-body text-ink-muted">
        <input type="checkbox" name="isPublished" defaultChecked className="accent-accent" />
        Publicada en la tienda
      </label>
      {error && <p className="text-body text-danger" role="alert">{error}</p>}
      <Button type="submit" variant={photo ? "primary" : "secondary"} disabled={pending} className="justify-self-start">
        {pending ? "Subiendo…" : "Subir manilla"}
      </Button>
    </form>
  );
}
