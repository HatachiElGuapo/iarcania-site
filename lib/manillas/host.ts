// La tienda tiene su propia dirección pública. Es la misma app que el panel
// personal, así que ahí solo se abre lo que está en esta lista; lo demás no existe.

export const STORE_HOST = "manillas.iarcania.com";
export const STORE_LOGIN = "/manillas/entrar";
const WORKSHOP = "/dashboard/manillas";

/** Página privada de un pedido. Su id es al azar (uuid v4): quien no tiene el enlace no la encuentra. */
export const trackPath = (orderId: string) => `/manillas/pedido/${orderId}`;

const under = (path: string, base: string) => path === base || path.startsWith(base + "/");

export const isStoreHost = (host: string | null | undefined) =>
  !!host && host.toLowerCase().replace(/\.?(:\d+)?$/, "") === STORE_HOST;

/** Origen de los enlaces que se mandan a otras personas: en línea siempre es la tienda, porque el panel es privado. */
export const publicOrigin = (host: string | null | undefined) =>
  !host || /(^|\.)iarcania\.com(:\d+)?$/i.test(host) ? `https://${STORE_HOST}` : `http://${host}`;

export type StoreAccess = "ok" | "no" | { redirect: string };

/** Qué hacer con una ruta pedida en la dirección de la tienda. */
export function storeAccess(path: string, isSeller: boolean): StoreAccess {
  if (path === "/") return { redirect: "/manillas" };
  if (under(path, "/manillas") || under(path, "/api/auth") || under(path, "/icons")) return "ok";
  if (path === "/login") return { redirect: STORE_LOGIN };
  if (under(path, WORKSHOP)) return isSeller ? "ok" : { redirect: STORE_LOGIN };
  return "no";
}

/** Cloudflare pone la IP real en cf-connecting-ip; x-forwarded-for lo puede inventar el visitante. */
export const clientIp = (h: Pick<Headers, "get">) =>
  h.get("cf-connecting-ip") || h.get("x-forwarded-for")?.split(",")[0]?.trim() || "sin-ip";
