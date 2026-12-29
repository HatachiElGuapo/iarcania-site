import data from "./books.json";

export type Book = {
  id: string;
  title: string;
  author: string;
  genre: string;
  price: number | null; // null = "Precio por confirmar"
  keep?: boolean; // se muestra, pero no se vende
  summary: string;
  details: string; // edición y estado
  noCover?: boolean;
  back?: string; // nombre del botón de la segunda foto
  signed?: boolean; // tiene foto de la firma
};

export const BOOKS = data as Book[];

export type BookState = "venta" | "vendido" | "guardado";

/** Hay un solo ejemplar de cada libro: vendido o guardado, no se puede pedir. */
export const bookState = (b: Book, sold: readonly string[]): BookState =>
  b.keep ? "guardado" : sold.includes(b.id) ? "vendido" : "venta";

export const cop = (n: number) => "$" + n.toLocaleString("es-CO");

export function orderMessage(books: Book[]): string {
  const known = books.reduce((sum, b) => sum + (b.price ?? 0), 0);
  const pending = books.some((b) => b.price == null);
  const total = !pending ? cop(known) : known ? `${cop(known)} más lo que está por confirmar` : "por confirmar";
  return [
    "Hola, quiero pedir:",
    ...books.map((b) => `- ${b.title}, ${b.author}: ${b.price == null ? "precio por confirmar" : cop(b.price)}`),
    `Total: ${total}`,
  ].join("\n");
}
