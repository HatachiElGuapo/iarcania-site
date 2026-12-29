// La librería tiene su propia dirección pública. Es la misma app que el panel
// personal: en ese host solo existe la página y sus fotos.

export const BOOKS_HOST = "libros.iarcania.com";
const PAGE = "/libreria";

export const isBooksHost = (host: string | null | undefined) =>
  !!host && host.toLowerCase().replace(/\.?(:\d+)?$/, "") === BOOKS_HOST;

/** Qué hacer con una petición a la dirección de la librería. Solo lectura: por ahí no entra ninguna Server Action. */
export function booksAccess(method: string, path: string): "ok" | "no" | { rewrite: string } {
  if (method !== "GET" && method !== "HEAD") return "no";
  if (path === "/") return { rewrite: PAGE };
  return path === PAGE || path.startsWith(PAGE + "/") || path.startsWith("/icons/") ? "ok" : "no";
}
