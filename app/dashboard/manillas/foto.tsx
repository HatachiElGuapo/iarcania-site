"use client";
/* eslint-disable @next/next/no-img-element -- la foto ya viene achicada y puede ser privada */

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { MAX_PHOTO_BYTES, fitPhoto } from "@/lib/manillas/piece-photo";
import { ActionForm } from "./action-form";
import { removePhoto } from "./actions";

/** Achica la foto en el celular. Al volver a dibujarla se pierden sus datos ocultos, como el lugar donde se tomó. */
export async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const cv = document.createElement("canvas");
  Object.assign(cv, fitPhoto(img.width, img.height));
  const x = cv.getContext("2d")!;
  x.fillStyle = "#fff";
  x.fillRect(0, 0, cv.width, cv.height);
  x.drawImage(img, 0, 0, cv.width, cv.height);
  img.close();
  for (const quality of [0.85, 0.7, 0.5]) {
    const blob = await new Promise<Blob | null>((done) => cv.toBlob(done, "image/jpeg", quality));
    if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
  }
  throw new Error("grande");
}

export function Foto({ id, name, photo, fixed = false }: { id: string; name: string; photo: string | null; fixed?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const { show } = useToast();
  const router = useRouter();

  async function upload(file: File) {
    setBusy(true);
    try {
      let body: Blob;
      try {
        body = await shrink(file);
      } catch {
        show({ message: "No pude abrir esa foto. Prueba con otra en JPG o PNG.", tone: "error" });
        return;
      }
      const res = await fetch(`/manillas/foto/${id}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body });
      const r = (await res.json()) as { ok: boolean; error?: string };
      show(r.ok ? { message: "Foto guardada." } : { message: r.error ?? "No se pudo guardar la foto.", tone: "error" });
      if (r.ok) router.refresh();
    } catch {
      show({ message: "No se pudo subir la foto. Revisa tu conexión.", tone: "error" });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="flex basis-full flex-wrap items-center gap-2.5">
      {photo && <img src={photo} alt={`Foto de ${name}`} loading="lazy" className="h-16 w-16 rounded-ui-sm object-cover" />}
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        aria-label={`Foto de ${name}`}
        onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
      />
      <Button size="sm" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Subiendo…" : photo ? "Cambiar foto" : "Subir foto"}
      </Button>
      {photo && !fixed && <ActionForm action={removePhoto} hidden={{ id }} submitLabel="Quitar foto" />}
    </div>
  );
}
