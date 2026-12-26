import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";

import { db } from "@/db";
import { rateLimits } from "@/db/schema";

/** Suma un intento a `key`; devuelve true si ya superó el límite. */
export async function hitRateLimit(
  key: string,
  limit: number,
  windowMs: number
): Promise<boolean> {
  const expired = sql`${rateLimits.resetAt} <= now()`;
  // Un solo upsert: leer y luego escribir dejaría pasar ráfagas en paralelo.
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(Date.now() + windowMs) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${expired} then excluded.reset_at else ${rateLimits.resetAt} end`,
      },
    })
    .returning({ count: rateLimits.count });

  return row!.count > limit;
}

export async function clearRateLimit(key: string): Promise<void> {
  await db.delete(rateLimits).where(eq(rateLimits.key, key));
}

// shortcut: confía en x-forwarded-for, que Vercel reescribe; detrás de otro
// proxy que no lo haga, el cliente podría falsificarlo.
export async function clientIp(): Promise<string> {
  const forwarded = (await headers()).get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || "desconocida";
}
