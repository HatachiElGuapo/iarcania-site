import { cop, totalText, type OrderedBook } from "./books";

/** El aviso de un pedido para quien vende. En WhatsApp, *así* sale en negrita. */
export function bookNotice(o: {
  number: number;
  customer: string;
  phone: string; // dígitos con indicativo, como en wa.me
  books: OrderedBook[];
  notes: string | null;
  url: string;
}): string {
  // Los asteriscos de quien escribe dañarían las negritas.
  const clean = (t: string) => t.replace(/\*/g, "").trim();
  return [
    "💰💰💰 *¡PEDIDO DE LIBROS!* 💰💰💰",
    `📚 Librería · Pedido #${o.number}`,
    "━━━━━━━━━━━━━━",
    ...o.books.map((b) => `📖 *${b.title}* · ${b.price == null ? "por confirmar" : cop(b.price)}`),
    `💵 Total: *${totalText(o.books)}*`,
    "━━━━━━━━━━━━━━",
    `👤 *${clean(o.customer)}*`,
    ...(o.notes ? [`📝 ${clean(o.notes)}`] : []),
    `💬 Escríbele: https://wa.me/${o.phone}`,
    "",
    `👉 Ver el pedido: ${o.url}`,
  ].join("\n");
}
