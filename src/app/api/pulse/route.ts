import { after, NextResponse } from "next/server";

import { getUnreadNotificationCount } from "@/features/notifications/queries";
import { getPendingBadgeCount } from "@/features/tasks/queries";
import { getSession } from "@/lib/auth/session";
import { processDueReminderTasks } from "@/lib/reminder-service";

/** Contadores de la campana y del ícono; de paso, entrega recordatorios. */
export async function GET() {
  if (!(await getSession())) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  after(() =>
    processDueReminderTasks().catch((error) =>
      console.error("No se pudieron procesar los recordatorios", error)
    )
  );

  const [unread, pending] = await Promise.all([
    getUnreadNotificationCount(),
    getPendingBadgeCount(),
  ]);
  return NextResponse.json(
    { unread, pending },
    { headers: { "Cache-Control": "no-store" } }
  );
}
