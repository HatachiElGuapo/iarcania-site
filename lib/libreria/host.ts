// La librería tiene su propia dirección pública. Es la misma app que el panel
// personal: en ese host solo existe la página y sus fotos.

export const BOOKS_HOST = "libros.iarcania.com";
const PAGE = "/libreria";
export const BOOKS_LOGIN = "/libreria/entrar";
export const BOOKS_PANEL = "/dashboard/libreria";
export const BOOKS_ORDER = "/api/libreria/pedido";

export const isBooksHost = (host: string | null | undefined) =>
  !!host && host.toLowerCase().replace(/\.?(:\d+)?$/, "") === BOOKS_HOST;

/** El enlace propio de un libro. En línea siempre es la dirección pública, porque el panel es privado. */
export const bookUrl = (host: string | null | undefined, id: string) =>
  `${booksOrigin(host)}${!host || onlineHost(host) ? "/" : PAGE}?libro=${id}`;

const onlineHost = (host: string) => /(^|\.)iarcania\.com(:\d+)?$/i.test(host);
export const booksOrigin = (host: string | null | undefined) => (!host || onlineHost(host) ? `https://${BOOKS_HOST}` : `http://${host}`);

/** Qué hacer con una petición a la dirección de la librería. "panel" = solo con la sesión de la librería. */
export function booksAccess(method: string, path: string): "ok" | "no" | "panel" | { rewrite: string } | { redirect: string } {
  if (path === BOOKS_PANEL) return "panel";
  if (path.startsWith("/api/auth/")) return "ok";
  if (path === BOOKS_ORDER) return method === "POST" ? "ok" : "no";
  // De aquí en adelante solo se lee: una Server Action no entra por la página pública.
  if (method !== "GET" && method !== "HEAD") return "no";
  if (path === "/") return { rewrite: PAGE };
  if (path === "/entrar") return { rewrite: BOOKS_LOGIN };
  if (path === "/login") return { redirect: BOOKS_LOGIN };
  return path === PAGE || path.startsWith(PAGE + "/") || path.startsWith("/icons/") ? "ok" : "no";
}
