import { and, asc, eq, ne, type SQL } from "drizzle-orm";

import { db } from "@/db";
import { mapProject } from "@/db/mappers";
import { projects } from "@/db/schema";
import type { Project } from "@/types";
import { requireSession } from "@/lib/auth/session";
import {
  accessibleProject,
  getReadOnlyProjectIds,
  inWorkspace,
} from "@/lib/access";

async function selectProjects(
  userId: string,
  filter?: SQL
): Promise<Project[]> {
  const rows = await db
    .select()
    .from(projects)
    .where(and(accessibleProject(userId), filter))
    .orderBy(asc(projects.sortOrder), asc(projects.createdAt));

  const readOnly = await getReadOnlyProjectIds(userId);
  return rows.map((row) => ({
    ...mapProject(row),
    readOnly: readOnly.has(row.id),
  }));
}

export async function getUserProjects(): Promise<Project[]> {
  const session = await requireSession();
  return selectProjects(session.uid);
}

export async function getProjectsByWorkspace(
  workspaceId: string | null
): Promise<Project[]> {
  const session = await requireSession();
  return selectProjects(session.uid, inWorkspace(workspaceId));
}

export async function getSharedProjects(): Promise<Project[]> {
  const session = await requireSession();
  return selectProjects(session.uid, ne(projects.userId, session.uid));
}

export async function getProjectById(id: string): Promise<Project | null> {
  const session = await requireSession();
  const [project] = await selectProjects(session.uid, eq(projects.id, id));
  return project ?? null;
}
