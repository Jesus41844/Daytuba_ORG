import { cache } from "react";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import type { SQL } from "drizzle-orm";

import { db } from "@/db";
import { projects, projectMembers, tasks, workspaceMembers } from "@/db/schema";
import { requireSession, type AuthUser } from "@/lib/auth/session";
import { ForbiddenError, NotFoundError } from "@/lib/errors";
import type { ProjectRole, WorkspaceRole } from "@/types";

export type ProjectAccess = {
  role: ProjectRole;
  readWrite: boolean;
};

export type WorkspaceAccess = {
  role: WorkspaceRole;
  readWrite: boolean;
};

export const getWorkspaceRole = cache(
  async (
    workspaceId: string,
    userId: string
  ): Promise<WorkspaceRole | null> => {
    const rows = await db
      .select({ role: workspaceMembers.role })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.userId, userId)
        )
      )
      .limit(1);

    return rows[0]?.role ?? null;
  }
);

/**
 * Condición sobre `projects`: propio, compartido o de un espacio del usuario.
 * Va dentro de cada consulta para no gastar un viaje previo a la base.
 */
export function accessibleProject(userId: string): SQL {
  return or(
    eq(projects.userId, userId),
    inArray(
      projects.id,
      db
        .select({ id: projectMembers.projectId })
        .from(projectMembers)
        .where(eq(projectMembers.userId, userId))
    ),
    inArray(
      projects.workspaceId,
      db
        .select({ id: workspaceMembers.workspaceId })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, userId))
    )
  )!;
}

/** Proyectos propios, compartidos y de sus espacios, con el rol efectivo. */
export async function getAccessibleProjects(
  userId: string
): Promise<{ id: string; role: ProjectRole }[]> {
  const rows = await db
    .select({
      id: projects.id,
      ownerId: projects.userId,
      memberRole: projectMembers.role,
      workspaceRole: workspaceMembers.role,
    })
    .from(projects)
    .leftJoin(
      projectMembers,
      and(
        eq(projectMembers.projectId, projects.id),
        eq(projectMembers.userId, userId)
      )
    )
    .leftJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, projects.workspaceId),
        eq(workspaceMembers.userId, userId)
      )
    )
    .where(accessibleProject(userId));

  return rows.flatMap((row) => {
    const role =
      row.ownerId === userId
        ? "owner"
        : resolveProjectRole(row.workspaceRole, row.memberRole);
    return role ? [{ id: row.id, role }] : [];
  });
}

/** Proyectos donde el usuario solo puede mirar: la interfaz no ofrece editar. */
export const getReadOnlyProjectIds = cache(
  async (userId: string): Promise<Set<string>> => {
    const accessible = await getAccessibleProjects(userId);
    return new Set(
      accessible.filter((p) => p.role === "viewer").map((p) => p.id)
    );
  }
);

const ROLE_RANK: Record<ProjectRole, number> = {
  viewer: 0,
  member: 1,
  co_owner: 2,
  owner: 3,
};

const FROM_WORKSPACE: Record<WorkspaceRole, ProjectRole> = {
  admin: "co_owner",
  member: "member",
  viewer: "viewer",
};

/** Con rol de espacio y de proyecto a la vez, gana el mayor. */
export function resolveProjectRole(
  workspaceRole?: WorkspaceRole | null,
  memberRole?: ProjectRole | null
): ProjectRole | null {
  const inherited = workspaceRole ? FROM_WORKSPACE[workspaceRole] : null;
  if (!inherited) return memberRole ?? null;
  if (!memberRole) return inherited;
  return ROLE_RANK[memberRole] > ROLE_RANK[inherited] ? memberRole : inherited;
}

/** `executor` permite consultar dentro de una transacción. */
export async function getProjectRole(
  projectId: string,
  userId: string,
  executor: Pick<typeof db, "select"> = db
): Promise<ProjectRole | null> {
  const [row] = await executor
    .select({
      ownerId: projects.userId,
      memberRole: projectMembers.role,
      workspaceRole: workspaceMembers.role,
    })
    .from(projects)
    .leftJoin(
      projectMembers,
      and(
        eq(projectMembers.projectId, projects.id),
        eq(projectMembers.userId, userId)
      )
    )
    .leftJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, projects.workspaceId),
        eq(workspaceMembers.userId, userId)
      )
    )
    .where(eq(projects.id, projectId))
    .limit(1);

  if (!row) return null;
  if (row.ownerId === userId) return "owner";
  return resolveProjectRole(row.workspaceRole, row.memberRole);
}

export const getProjectAccess = cache(
  async (
    projectId: string,
    session: AuthUser
  ): Promise<ProjectAccess | null> => {
    const role = await getProjectRole(projectId, session.uid);
    return role ? { role, readWrite: role !== "viewer" } : null;
  }
);

/** Sin control de acceso: quien la use debe llamar a canAccessTask. */
export const getTaskRow = cache(async (taskId: string) => {
  const rows = await db
    .select()
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .limit(1);
  return rows[0] ?? null;
});

export async function requireWorkspaceAccess(
  workspaceId: string,
  opts: { write?: boolean } = {}
): Promise<WorkspaceAccess> {
  const session = await requireSession();
  const role = await getWorkspaceRole(workspaceId, session.uid);
  if (!role) throw new NotFoundError("El espacio de trabajo");

  const readWrite = role !== "viewer";
  if (opts.write && !readWrite) {
    throw new ForbiddenError(
      "No tienes permisos de edición en este espacio de trabajo"
    );
  }
  return { role, readWrite };
}

export async function requireWorkspaceAdmin(
  workspaceId: string
): Promise<void> {
  await requireWorkspaceAccess(workspaceId);
  const session = await requireSession();
  const role = await getWorkspaceRole(workspaceId, session.uid);
  if (role !== "admin") {
    throw new ForbiddenError(
      "Solo los administradores pueden hacer esta acción"
    );
  }
}

export async function requireProjectAccess(
  projectId: string,
  opts: { write?: boolean } = {}
): Promise<ProjectAccess> {
  const session = await requireSession();
  const access = await getProjectAccess(projectId, session);
  if (!access) throw new NotFoundError("El proyecto");
  if (opts.write && !access.readWrite) {
    throw new ForbiddenError("No tienes permisos de edición en este proyecto");
  }
  return access;
}

/** El owner gestiona al momento; el co_owner solo mediante solicitud. */
export async function requireProjectManager(
  projectId: string
): Promise<{ session: AuthUser; isOwner: boolean }> {
  const session = await requireSession();
  const role = await getProjectRole(projectId, session.uid);
  if (!role) throw new NotFoundError("El proyecto");
  if (role !== "owner" && role !== "co_owner") {
    throw new ForbiddenError("No tienes permisos para gestionar este proyecto");
  }
  return { session, isOwner: role === "owner" };
}

export async function canAccessTask(
  task: { userId: string; projectId: string | null },
  session: AuthUser
): Promise<boolean> {
  if (task.userId === session.uid) return true;
  if (!task.projectId) return false;
  const access = await getProjectAccess(task.projectId, session);
  return access !== null;
}

export async function requireTaskAccess(
  row: { userId: string; projectId: string | null },
  opts: { write?: boolean } = {}
): Promise<ProjectAccess | null> {
  const session = await requireSession();
  const own = row.userId === session.uid;
  const access = row.projectId
    ? await getProjectAccess(row.projectId, session)
    : null;
  // La tarea propia es editable, salvo que en su proyecto solo se tenga lectura.
  if (own && access?.role !== "viewer")
    return { role: "owner", readWrite: true };
  if (!access) throw new NotFoundError("La tarea");
  if (opts.write && !access.readWrite) {
    throw new ForbiddenError("No tienes permisos de edición en esta tarea");
  }
  return access;
}

/**
 * Condición sobre `tasks` según el área: undefined = todas, null = Personal,
 * id = ese espacio de trabajo.
 */
export function visibleTask(userId: string, workspaceId?: string | null): SQL {
  const inProjects = inArray(
    tasks.projectId,
    db
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(
          accessibleProject(userId),
          workspaceId === undefined ? undefined : inWorkspace(workspaceId)
        )
      )
  );
  if (workspaceId === undefined) {
    return or(eq(tasks.userId, userId), inProjects)!;
  }
  if (workspaceId !== null) return inProjects;
  return or(
    inProjects,
    and(isNull(tasks.projectId), eq(tasks.userId, userId))
  )!;
}

export function inWorkspace(workspaceId: string | null): SQL {
  return workspaceId === null
    ? isNull(projects.workspaceId)
    : eq(projects.workspaceId, workspaceId);
}
