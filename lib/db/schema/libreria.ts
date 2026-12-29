import { boolean, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { users } from "./auth";

// Librería pública (/libreria). Los libros viven en lib/libreria/books.json;
// aquí solo está lo que cambia desde el panel. Nada que ver con libros.ts, que
// es la lista personal de lectura.
export const bookstore = pgTable("bookstore", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  whatsapp: text("whatsapp"), // solo dígitos, con indicativo (wa.me)
  about: text("about"), // quién vende, desde dónde y cómo entrega
  isOpen: boolean("is_open").notNull().default(false),
  sold: text("sold").array().notNull().default(sql`'{}'::text[]`), // ids de books.json
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
