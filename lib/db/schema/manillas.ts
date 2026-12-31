import {
  pgTable,
  uuid,
  text,
  integer,
  numeric,
  boolean,
  jsonb,
  serial,
  timestamp,
  index,
  uniqueIndex,
  check,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";
import type { Pattern } from "../../manillas/pattern";

// Tienda de manillas de chaquira. Es el único dominio con una cara pública
// (/manillas). Hay una tienda por vendedor (bracelet_shop), cada una con su
// página, su nombre y su is_open. La más antigua es la de quien administra: está
// en /manillas y es quien invita; las demás, en /manillas/<slug>. Diseños,
// cuentas y pedidos son de cada vendedor (user_id), así que cada quien cobra lo suyo. Los precios nulos significan "por confirmar", nunca cero.

const money = (name: string) => numeric(name, { precision: 12, scale: 2, mode: "number" });

export const braceletShop = pgTable("bracelet_shop", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: text("slug").unique(), // su dirección; nulo = la de quien administra
  brand: text("brand").notNull().default("Manillas de chaquira"),
  sellerName: text("seller_name"), // cómo firma sus piezas
  whatsapp: text("whatsapp"), // solo dígitos, con indicativo (wa.me)
  paymentInfo: text("payment_info"), // cómo le pagan: se muestra al hacer un pedido con precio
  deliveryInfo: text("delivery_info"), // ciudad, envío y tiempo de tejido: se ve en cada pieza suya
  isOpen: boolean("is_open").notNull().default(false),
  // Tarifa del diseñador: base + cuentas × precio por cuenta.
  basePrice: money("base_price"),
  beadPrice: money("bead_price"),
  // Costos para calcular la ganancia: por cuenta, y fijo por manilla.
  beadCost: money("bead_cost"),
  kitCost: money("kit_cost"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Enlace de un solo uso para sumar un vendedor. Se guarda el hash, no el enlace. */
export const braceletInvites = pgTable("bracelet_invites", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  sellerName: text("seller_name").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Enlace de un solo uso para que un vendedor ponga una contraseña nueva. Aparte de las
 * invitaciones a propósito: un enlace nunca puede servir para lo otro. */
export const braceletPasswordResets = pgTable("bracelet_password_resets", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id") // la cuenta que cambia de contraseña
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const braceletBeads = pgTable(
  "bracelet_beads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    code: text("code").notNull(), // lo que guardan los patrones en palette
    name: text("name").notNull(),
    hex: text("hex").notNull(),
    stock: integer("stock").notNull().default(0),
    sortOrder: integer("sort_order").notNull().default(0),
  },
  (t) => ({
    codeUq: uniqueIndex("bracelet_beads_user_code_uq").on(t.userId, t.code),
    hexCheck: check("bracelet_beads_hex_chk", sql`${t.hex} ~ '^#[0-9a-fA-F]{6}$'`),
  }),
);

export const braceletDesigns = pgTable(
  "bracelet_designs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    theme: text("theme"),
    description: text("description"),
    price: money("price"),
    photo: text("photo"), // ruta: en /public, o la de bracelet_photos
    pattern: jsonb("pattern").$type<Pattern>().notNull(),
    isPublished: boolean("is_published").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("bracelet_designs_user_idx").on(t.userId),
  }),
);

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/** Foto de la pieza terminada, ya achicada (JPEG). Va aparte para que el catálogo no la cargue, y entra en el respaldo de la base. */
export const braceletPhotos = pgTable("bracelet_photos", {
  designId: uuid("design_id")
    .primaryKey()
    .references(() => braceletDesigns.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/** Avisos por WhatsApp a quien vende sin usar el panel. Los envía el flujo de n8n «Avisos a vendedores de manillas». */
export const braceletNotices = pgTable("bracelet_notices", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  phone: text("phone").notNull(), // solo dígitos, con indicativo
  message: text("message").notNull(),
  tries: integer("tries").notNull().default(0),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const braceletOrders = pgTable(
  "bracelet_orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    number: serial("number").notNull(), // el que se le dice al cliente
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    designId: uuid("design_id").references(() => braceletDesigns.id, { onDelete: "set null" }),
    // Copia del diseño al momento de encargar: editar o borrar el diseño
    // después no cambia lo que el cliente pidió.
    designName: text("design_name").notNull(),
    pattern: jsonb("pattern").$type<Pattern>().notNull(),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    wristCm: integer("wrist_cm").notNull(),
    quantity: integer("quantity").notNull(),
    unitPrice: money("unit_price"),
    notes: text("notes"),
    status: text("status").notNull().default("cotizado"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    userIdx: index("bracelet_orders_user_idx").on(t.userId, t.createdAt),
    statusCheck: check(
      "bracelet_orders_status_chk",
      sql`${t.status} IN ('cotizado','confirmado','en_produccion','listo','entregado')`,
    ),
    quantityCheck: check("bracelet_orders_quantity_chk", sql`${t.quantity} BETWEEN 1 AND 50`),
  }),
);
