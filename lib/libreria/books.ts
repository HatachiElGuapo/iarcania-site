import data from "./books.json";

export type Book = {
  id: string;
  title: string;
  author: string;
  genre: string;
  price: number | null; // null = "Precio por confirmar"
  keep?: boolean; // se muestra, pero no se vende; si tiene precio, queda guardado y no se ve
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

export const STATE_TEXT = { guardado: "No está a la venta", vendido: "Vendido" } as const;

export const cop = (n: number) => "$" + n.toLocaleString("es-CO");

/** Lo que se guarda de cada libro en un pedido: el precio del día en que se pidió. */
export type OrderedBook = Pick<Book, "id" | "title" | "author" | "price">;

export function totalText(books: Pick<Book, "price">[]): string {
  const known = books.reduce((sum, b) => sum + (b.price ?? 0), 0);
  const pending = books.some((b) => b.price == null);
  return !pending ? cop(known) : known ? `${cop(known)} más lo que está por confirmar` : "por confirmar";
}

export function orderMessage(books: OrderedBook[]): string {
  return [
    "Quiero pedir:",
    ...books.map((b) => `- ${b.title}, ${b.author}: ${b.price == null ? "precio por confirmar" : cop(b.price)}`),
    `Total: ${totalText(books)}`,
  ].join("\n");
}
