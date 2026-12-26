import { and, eq, max } from "drizzle-orm";

import { db } from "@/db";
import type { MoodleCredentialRow } from "@/db/schema";
import { moodleCredentials, projects, tasks } from "@/db/schema";
import { createNotification } from "@/features/notifications/service";
import { decrypt } from "./crypto";
import { MoodleClient } from "./client";
import {
  buildCourseMap,
  moodleChanges,
  moodleCourseToProject,
  moodleEventToTask,
} from "./parser";
import { parseAppDate } from "@/lib/dates";
import { MOODLE_PLATFORMS } from "../types";
import type { MoodleSyncResult } from "../types";

/**
 * Núcleo de sincronización para una sola credencial de Moodle. No depende de
 * sesión ni de contexto de request: lo reutilizan tanto la acción manual
 * (verificada por sesión, un usuario) como el barrido de cron (todas las
 * filas de `moodle_credentials`, de todos los usuarios).
 */
export async function syncMoodleCredentialRow(
  credRow: MoodleCredentialRow
): Promise<MoodleSyncResult> {
  const { userId, platform } = credRow;
  const password = decrypt(credRow.encryptedPassword, credRow.iv, credRow.tag);
  const baseUrl = MOODLE_PLATFORMS[platform].baseUrl;

  const client = new MoodleClient({
    baseUrl,
    username: credRow.username,
    password,
  });
  await client.login();

  const test = await client.testConnection();
  if (!test.valid) {
    throw new Error(
      `Sesión con ${baseUrl} no válida. Verifica tus credenciales y que la plataforma esté disponible.`
    );
  }

  const [courses, events] = await Promise.all([
    client.getEnrolledCourses(),
    client.getUpcomingEvents(60),
  ]);

  const courseMap = buildCourseMap(courses);
  const projectMap = new Map<number, string>(); // courseId → projectId
  const errors: string[] = [];

  // Lo ya importado se lee de una vez: consultar por curso y por evento hacía
  // la sincronización muy lenta.
  const [projectRows, taskRows, [projectMax], [taskMax]] = await Promise.all([
    db
      .select()
      .from(projects)
      .where(
        and(eq(projects.userId, userId), eq(projects.moodlePlatform, platform))
      ),
    db
      .select()
      .from(tasks)
      .where(and(eq(tasks.userId, userId), eq(tasks.moodlePlatform, platform))),
    db
      .select({ value: max(projects.sortOrder) })
      .from(projects)
      .where(eq(projects.userId, userId)),
    db
      .select({ value: max(tasks.sortOrder) })
      .from(tasks)
      .where(eq(tasks.userId, userId)),
  ]);
  const projectByCourse = new Map(
    projectRows.map((row) => [row.moodleCourseId, row])
  );
  const taskByAssignment = new Map(
    taskRows.map((row) => [row.moodleAssignmentId, row])
  );
  let nextProjectOrder = (projectMax?.value ?? -1) + 1;
  let nextTaskOrder = (taskMax?.value ?? -1) + 1;

  // Sync courses → projects
  for (const course of courses) {
    try {
      const current = projectByCourse.get(String(course.id));

      if (current) {
        projectMap.set(course.id, current.id);
        // Update name in case shortname changed
        if (current.name !== (course.shortname || course.fullname)) {
          await db
            .update(projects)
            .set({
              name: course.shortname || course.fullname,
              description:
                course.fullname !== course.shortname ? course.fullname : null,
              updatedAt: new Date(),
            })
            .where(eq(projects.id, current.id));
        }
      } else {
        const projectData = moodleCourseToProject(course, platform, userId);
        const inserted = await db
          .insert(projects)
          .values({ ...projectData, sortOrder: nextProjectOrder++ })
          .returning();
        projectMap.set(course.id, inserted[0]!.id);
      }
    } catch (err) {
      errors.push(
        `Error en curso ${course.shortname}: ${err instanceof Error ? err.message : "desconocido"}`
      );
    }
  }

  // Sync events → tasks (linked to projects), con detección de cambios en
  // tareas ya importadas (fecha/título) para notificar novedades.
  for (const event of events) {
    try {
      const course =
        event.courseid != null ? courseMap.get(event.courseid) : undefined;
      const projectId =
        event.courseid != null ? projectMap.get(event.courseid) : undefined;

      const taskData = moodleEventToTask(
        event,
        course,
        platform,
        userId,
        projectId
      );
      const newDueDate = parseAppDate(taskData.dueDate);

      const current = taskByAssignment.get(String(event.id));

      if (current) {
        const changes = moodleChanges(current, {
          title: taskData.title,
          description: taskData.description,
          dueDate: newDueDate,
        });
        if (Object.keys(changes).length === 0) continue;

        await db
          .update(tasks)
          .set({ ...changes, updatedAt: new Date() })
          .where(eq(tasks.id, current.id));

        // Ya no es accionable: se refleja el cambio, pero sin notificar.
        if (
          current.isArchived ||
          current.status === "completed" ||
          current.status === "cancelled"
        ) {
          continue;
        }

        const dueDateChanged = "dueDate" in changes;
        const titleChanged = "title" in changes;
        if (dueDateChanged || titleChanged) {
          const summary = [
            dueDateChanged ? "cambió de fecha" : null,
            titleChanged ? `se renombró a "${taskData.title}"` : null,
          ].filter((v): v is string => v !== null);

          await createNotification({
            userId,
            type: "info",
            title: "Moodle actualizó una tarea",
            body: `"${current.title}" ${summary.join(" y ")}`,
            url: `/dashboard/tasks/${current.id}`,
          });
        }
      } else {
        const [inserted] = await db
          .insert(tasks)
          .values({
            ...taskData,
            startDate: null,
            dueDate: newDueDate,
            reminderAt: null,
            moodleTitle: taskData.title,
            moodleDescription: taskData.description,
            moodleDueDate: newDueDate,
            completedAt: null,
            sortOrder: nextTaskOrder++,
          })
          .returning();
        taskByAssignment.set(inserted!.moodleAssignmentId, inserted!);
      }
    } catch (err) {
      errors.push(
        `Error en evento ${event.id}: ${err instanceof Error ? err.message : "desconocido"}`
      );
    }
  }

  await db
    .update(moodleCredentials)
    .set({ lastSyncAt: new Date(), updatedAt: new Date() })
    .where(eq(moodleCredentials.id, credRow.id));

  return {
    platform,
    courses: courses.length,
    assignments: events.length,
    errors,
  };
}
