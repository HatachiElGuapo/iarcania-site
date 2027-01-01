import { cop, unitLabel } from "./pattern";

/** El aviso de un encargo para quien vende. En WhatsApp, *así* sale en negrita. */
export function orderNotice(o: {
  number: number;
  brand: string;
  customer: string;
  phone: string; // dígitos con indicativo, como en wa.me
  design: string;
  quantity: number;
  earring: boolean;
  single?: boolean;
  wristCm: number;
  total: number | null;
  notes: string | null;
  url: string;
}): string {
  // Los asteriscos de quien escribe dañarían las negritas.
  const clean = (t: string) => t.replace(/\*/g, "").trim();
  return [
    "💰💰💰 *¡NUEVO ENCARGO!* 💰💰💰",
    `📿 ${clean(o.brand)} · Pedido #${o.number}`,
    "━━━━━━━━━━━━━━",
    `🎨 *${clean(o.design)}*`,
    `🔢 ${o.quantity} ${unitLabel(o, o.quantity)}${o.earring ? "" : ` · muñeca de ${o.wristCm} cm`}`,
    `💵 *${o.total == null ? "Precio por confirmar" : cop(o.total)}*`,
    "━━━━━━━━━━━━━━",
    `👤 *${clean(o.customer)}*`,
    ...(o.notes ? [`📝 ${clean(o.notes)}`] : []),
    `💬 Escríbele: https://wa.me/${o.phone}`,
    "",
    `👉 Ver el pedido: ${o.url}`,
  ].join("\n");
}
