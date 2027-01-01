// La tienda tiene su propia dirección pública. Es la misma app que el panel
// personal, así que ahí solo se abre lo que está en esta lista; lo demás no existe.

export const STORE_HOST = "manillas.iarcania.com";
export const STORE_LOGIN = "/manillas/entrar";
const WORKSHOP = "/dashboard/manillas";

/** Página privada de un pedido. Su id es al azar (uuid v4): quien no tiene el enlace no la encuentra. */
export const trackPath = (orderId: string) => `/manillas/pedido/${orderId}`;

/** La página de una tienda. La de quien administra no tiene `slug`. */
export const storePath = (shop: { slug: string | null } | null | undefined) => (shop?.slug ? `/manillas/${shop.slug}` : "/manillas");

// Lo que ya existe bajo /manillas: ninguna tienda puede llamarse así.
const TAKEN = new Set(["entrar", "unirse", "clave", "pedido", "foto", "tienda", "admin"]);

/** Un nombre en letras de dirección: «José Ñ» → «jose-n». */
export const slugify = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Direcciones posibles para una tienda, de la más corta a la más larga; la última lleva `tail` para no repetirse. */
export function storeSlugs(name: string, tail: string): string[] {
  const full = slugify(name);
  return [full.split("-")[0], full, `${full || "tienda"}-${tail}`].filter((x) => x.length > 1 && !TAKEN.has(x));
}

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
