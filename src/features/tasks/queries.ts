"use server";

import {
  and,
  arrayContains,
  asc,
  count,
  desc,
  eq,
  isNotNull,
  lte,
  notInArray,
  or,
  sql,
  type Column,
  type SQL,
} from "drizzle-orm";

import { db } from "@/db";
import { mapTask } from "@/db/mappers";
import {
  projectMembers,
  projects,
  tasks,
  users,
  workspaceMembers,
} from "@/db/schema";
import type { Task } from "@/types";
import { requireSession } from "@/lib/auth/session";
import { dateKey, parseAppDate } from "@/lib/dates";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import {
  canAccessTask,
  getProjectAccess,
  getReadOnlyProjectIds,
  getTaskRow,
  visibleTask,
} from "@/lib/access";

export type TaskFilters = {
  projectId?: string;
  status?: Task["status"];
  priority?: Task["priority"];
  categoryId?: string;
  assigneeId?: string;
  workspaceId?: string | null;
  search?: string;
  limit?: number;
};

export type AssignableUser = {
  id: string;
  displayName: string;
  email: string;
  photoUrl: string | null;
};

async function mapListedTasks(
  rows: (typeof tasks.$inferSelect)[],
  userId: string
): Promise<Task[]> {
  const readOnly = await getReadOnlyProjectIds(userId);
  return rows.map((row) => ({
    ...mapTask(row),
    readOnly: readOnly.has(row.projectId ?? ""),
  }));
}

const isDone = sql`(${tasks.status} in ('completed', 'cancelled'))`;

/** Minúsculas y sin tildes, para que "capitulo" encuentre "Capítulo". */
function unaccent(value: SQL | Column) {
  return sql`translate(lower(${value}), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')`;
}

export async function getUserTasks(filters: TaskFilters = {}): Promise<Task[]> {
  const session = await requireSession();
  // Los comodines de LIKE (barra, % y _) se buscan tal cual.
  const search = filters.search?.trim().replace(/[\\%_]/g, "\\$&");
  const pattern = search && unaccent(sql`${`%${search}%`}`);
  const query = db
    .select()
    .from(tasks)
    .where(
      and(
        visibleTask(session.uid, filters.workspaceId),
        eq(tasks.isArchived, false),
        filters.projectId ? eq(tasks.projectId, filters.projectId) : undefined,
        filters.status ? eq(tasks.status, filters.status) : undefined,
        filters.priority ? eq(tasks.priority, filters.priority) : undefined,
        filters.assigneeId
          ? eq(tasks.assigneeId, filters.assigneeId)
          : undefined,
        filters.categoryId
          ? arrayContains(tasks.categories, [filters.categoryId])
          : undefined,
        pattern
          ? or(
              sql`${unaccent(tasks.title)} like ${pattern}`,
              sql`${unaccent(tasks.description)} like ${pattern}`
            )
          : undefined
      )
    )
    // Lo pendiente primero y por vencimiento; lo terminado, al final.
    .orderBy(
      isDone,
      sql`case when ${isDone} then null else ${tasks.dueDate} end`,
      desc(tasks.createdAt)
    );

  const rows = await (filters.limit ? query.limit(filters.limit) : query);
  return mapListedTasks(rows, session.uid);
}

export async function getTaskById(taskId: string): Promise<Task | null> {
  const session = await requireSession();
  const row = await getTaskRow(taskId);
  return row && (await canAccessTask(row, session)) ? mapTask(row) : null;
}

/**
 * Cuenta de tareas accionables ya vencidas o que vencen hoy, para el badge
 * del ícono de la PWA (navigator.setAppBadge).
 *
 * Es la UNIÓN de las tarjetas "Vencidas" y "Para hoy" del dashboard, no su
 * suma: una tarea que vencía hoy más temprano cuenta en ambas tarjetas pero
 * una sola vez aquí.
 *
 * Lee el espacio activo aquí porque lo llama /api/pulse, sin página que lo pase.
 */
export async function getPendingBadgeCount(): Promise<number> {
  const session = await requireSession();
  const activeWorkspaceId = await getActiveWorkspaceId();

  const endOfToday = parseAppDate(dateKey(), { endOfDay: true })!;

  const [row] = await db
    .select({ total: count() })
    .from(tasks)
    .where(
      and(
        visibleTask(session.uid, activeWorkspaceId),
        eq(tasks.isArchived, false),
        isNotNull(tasks.dueDate),
        lte(tasks.dueDate, endOfToday),
        notInArray(tasks.status, ["completed", "cancelled"])
      )
    );

  return row!.total;
}

export async function getArchivedTasks(): Promise<Task[]> {
  const session = await requireSession();

  const rows = await db
    .select()
    .from(tasks)
    .where(and(visibleTask(session.uid), eq(tasks.isArchived, true)))
    .orderBy(desc(tasks.updatedAt));

  return mapListedTasks(rows, session.uid);
}

export async function getTasksForCalendar(
  workspaceId?: string | null
): Promise<Task[]> {
  const session = await requireSession();

  const rows = await db
    .select()
    .from(tasks)
    .where(
      and(
        visibleTask(session.uid, workspaceId),
        eq(tasks.isArchived, false),
        isNotNull(tasks.dueDate)
      )
    )
    .orderBy(asc(tasks.dueDate));

  return rows.map(mapTask);
}

/**
 * Nota: Lee getActiveWorkspaceId() internamente porque es llamado como
 * Server Action directo desde un client component (sidebar-search.tsx),
 * sin Server Component padre que pase el workspace.
 */
export async function searchTasks(search: string): Promise<Task[]> {
  if (!search.trim()) return [];
  return getUserTasks({
    search,
    workspaceId: await getActiveWorkspaceId(),
    limit: 15,
  });
}

export async function getAssignableUsers(
  projectId?: string | null
): Promise<AssignableUser[]> {
  const session = await requireSession();

  const result = new Map<string, AssignableUser>();
  result.set(session.uid, {
    id: session.uid,
    displayName: session.displayName || session.email,
    email: session.email,
    photoUrl: session.photoUrl,
  });

  if (!projectId) return [...result.values()];

  const access = await getProjectAccess(projectId, session);
  if (!access) return [...result.values()];

  const [ownerRows, memberRows, workspaceRows] = await Promise.all([
    db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        photoUrl: users.photoUrl,
      })
      .from(projects)
      .innerJoin(users, eq(users.id, projects.userId))
      .where(eq(projects.id, projectId))
      .limit(1),
    db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        photoUrl: users.photoUrl,
      })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, projectId)),
    db
      .select({
        id: users.id,
        displayName: users.displayName,
        email: users.email,
        photoUrl: users.photoUrl,
      })
      .from(projects)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.workspaceId, projects.workspaceId!)
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(projects.id, projectId)),
  ]);

  for (const row of [...ownerRows, ...memberRows, ...workspaceRows]) {
    result.set(row.id, { ...row, displayName: row.displayName || row.email });
  }

  return [...result.values()];
}
