"use server";

import { and, asc, desc, eq, notInArray, sql } from "drizzle-orm";

import { db } from "@/db";
import { mapTask } from "@/db/mappers";
import { tasks } from "@/db/schema";
import type { Task } from "@/types";
import { requireSession } from "@/lib/auth/session";
import { visibleTask } from "@/lib/access";

/** Pendientes por fecha (sin fecha al final), luego prioridad y antigüedad. */
export async function getInbox(): Promise<Task[]> {
  const session = await requireSession();

  const rows = await db
    .select()
    .from(tasks)
    .where(
      and(
        visibleTask(session.uid),
        eq(tasks.isArchived, false),
        notInArray(tasks.status, ["completed", "cancelled"])
      )
    )
    .orderBy(
      asc(tasks.dueDate),
      sql`array_position(array['urgent','high','medium','low'], ${tasks.priority}::text)`,
      desc(tasks.createdAt)
    );

  return rows.map(mapTask);
}
