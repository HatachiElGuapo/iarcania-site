import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL no está definida");
}

// `next dev` recarga este módulo en cada guardado de un archivo de
// servidor (Fast Refresh) — sin guardar el cliente en globalThis, cada
// recarga abría un pool nuevo sin cerrar el anterior, y una sesión larga
// de desarrollo terminaba agotando max_connections de Postgres ("sorry,
// too many clients already"). globalThis sobrevive la recarga del
// módulo, el proceso de Node no.
const globalForDb = globalThis as unknown as { __iarcaniaDb?: ReturnType<typeof postgres> };

const client = globalForDb.__iarcaniaDb ?? postgres(connectionString, { max: 10 });
if (process.env.NODE_ENV !== "production") globalForDb.__iarcaniaDb = client;

export const db = drizzle(client, { schema });
