"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { scheduleBlocks } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import type { ActionResult } from "@/lib/errors";
import { scheduleBlockSchema, type ScheduleBlockInput } from "@/lib/validations";
import {
  SCHEDULE_PDF_MAX_BYTES,
  SCHEDULE_PDF_TOO_BIG,
  type ScheduleBlock,
} from "./types";
import {
  parseSchedulePdfBuffer,
  type ParsedScheduleEntry,
} from "@/lib/schedule-pdf";

function mapScheduleBlock(
  row: typeof scheduleBlocks.$inferSelect
): ScheduleBlock {
  return {
    id: row.id,
    userId: row.userId,
    name: row.name,
    dayOfWeek: row.dayOfWeek,
    startTime: row.startTime,
    endTime: row.endTime,
    color: row.color,
    pdfUrl: row.pdfUrl,
    pdfName: row.pdfName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function getUserSchedule(): Promise<ScheduleBlock[]> {
  const session = await requireSession();

  const rows = await db
    .select()
    .from(scheduleBlocks)
    .where(eq(scheduleBlocks.userId, session.uid));

  return rows.map(mapScheduleBlock);
}

export async function createScheduleBlock(
  input: ScheduleBlockInput
): Promise<ActionResult<ScheduleBlock>> {
  try {
    const session = await requireSession();
    const parsed = scheduleBlockSchema.safeParse(input);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]!.message };
    }

    const inserted = await db
      .insert(scheduleBlocks)
      .values({
        userId: session.uid,
        ...parsed.data,
      })
      .returning();

    revalidatePath("/dashboard", "layout");

    return { success: true, data: mapScheduleBlock(inserted[0]!) };
  } catch (error) {
    console.error("Error creating schedule block:", error);
    return { success: false, error: "Error al crear el bloque de horario" };
  }
}

export async function deleteScheduleBlock(id: string): Promise<ActionResult> {
  try {
    const session = await requireSession();

    const rows = await db
      .select({ userId: scheduleBlocks.userId })
      .from(scheduleBlocks)
      .where(eq(scheduleBlocks.id, id))
      .limit(1);

    if (!rows[0]) return { success: false, error: "Bloque no encontrado" };
    if (rows[0].userId !== session.uid)
      return { success: false, error: "No autorizado" };

    await db.delete(scheduleBlocks).where(eq(scheduleBlocks.id, id));

    revalidatePath("/dashboard", "layout");

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Error deleting schedule block:", error);
    return { success: false, error: "Error al eliminar el bloque" };
  }
}

export async function parseSchedulePdf(
  formData: FormData
): Promise<ActionResult<ParsedScheduleEntry[]>> {
  try {
    await requireSession();

    const file = formData.get("pdf") as File | null;
    if (!file) {
      return { success: false, error: "No se envió ningún archivo" };
    }

    if (file.type !== "application/pdf") {
      return { success: false, error: "Solo se permiten archivos PDF" };
    }

    if (file.size > SCHEDULE_PDF_MAX_BYTES) {
      return { success: false, error: SCHEDULE_PDF_TOO_BIG };
    }

    const arrayBuffer = await file.arrayBuffer();
    const entries = await parseSchedulePdfBuffer(arrayBuffer);

    return { success: true, data: entries };
  } catch (error) {
    console.error("Error parsing schedule PDF:", error);
    return { success: false, error: "Error al leer el PDF. Intenta con otro archivo." };
  }
}
