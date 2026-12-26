import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL no está configurada");
}

function createPool() {
  const url = new URL(connectionString!);
  // Sin esto, pg trata sslmode=require como verify-full y rechaza el
  // certificado propio de Supabase.
  if (url.searchParams.has("sslmode")) {
    url.searchParams.set("uselibpqcompat", "true");
  }

  const pool = new Pool({
    connectionString: url.toString(),
    max: 6,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 10_000,
  });
  // Sin este oyente, una conexión inactiva que se corta tumba el proceso.
  pool.on("error", (error) => console.error("Conexión a la base perdida", error));
  return pool;
}

const globalForDb = globalThis as unknown as { pool?: Pool };

// pg resuelve cada consulta en un viaje de red; postgres.js necesitaba dos.
export const db = drizzle((globalForDb.pool ??= createPool()), { schema });

export { schema };
