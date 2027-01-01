// El enlace propio de cada pieza. Lleva su nombre para que se lea bien, pero solo
// cuenta el final (los primeros 8 del id): si le cambian el nombre, sigue sirviendo.
import { publicOrigin, slugify } from "./host";

type Piece = { id: string; name: string };

export const piecePath = (store: string, d: Piece) =>
  `${store}?pieza=${[slugify(d.name), d.id.slice(0, 8)].filter(Boolean).join("-")}`;

/** La pieza de ese enlace, o undefined si ya no está entre estas. */
export function findPiece<T extends Piece>(pieces: T[], ref: string): T | undefined {
  const tail = ref.slice(-8).toLowerCase();
  return /^[0-9a-f]{8}$/.test(tail) ? pieces.find((d) => d.id.startsWith(tail)) : undefined;
}

/** Abre el menú de compartir del celular; donde no hay, copia el enlace. Devuelve true si lo copió. */
export async function shareLink(link: string, title: string): Promise<boolean> {
  const url = new URL(link, publicOrigin(location.host)).href; // un enlace completo queda igual
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return false;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return false; // cerró el menú
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    window.prompt("Copia el enlace:", url);
    return false;
  }
}
