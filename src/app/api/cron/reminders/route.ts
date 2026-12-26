import { lt } from "drizzle-orm";
import { NextResponse } from "next/server";

import { db } from "@/db";
import { passwordResetTokens, rateLimits, sessions } from "@/db/schema";
import { processDueReminderTasks } from "@/lib/reminder-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

async function purgeExpired(): Promise<void> {
  const now = new Date();
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
  await db
    .delete(passwordResetTokens)
    .where(lt(passwordResetTokens.expiresAt, now));
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  // Con su propio catch: la limpieza no debe impedir los recordatorios.
  await purgeExpired().catch((error) =>
    console.error("Limpieza de caducados fallida:", error)
  );

  try {
    const summary = await processDueReminderTasks();
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("Cron de recordatorios fallido:", error);
    return NextResponse.json(
      { ok: false, error: "Error al procesar recordatorios" },
      { status: 500 }
    );
  }
}