"use server";

import { desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { mapProject } from "@/db/mappers";
import { projects } from "@/db/schema";
import type { ManageResult, Project } from "@/types";
import { requireSession } from "@/lib/auth/session";
import { toActionError, validationResult } from "@/lib/action-errors";
import { type ActionResult } from "@/lib/errors";
import { requireWorkspaceAccess } from "@/lib/access";
import { manageProject } from "@/features/collaboration/service";
import {
  createProjectSchema,
  type CreateProjectInput,
} from "@/lib/validations";

async function getNextSortOrder(userId: string): Promise<number> {
  const rows = await db
    .select({ sortOrder: projects.sortOrder })
    .from(projects)
    .where(eq(projects.userId, userId))
    .orderBy(desc(projects.sortOrder))
    .limit(1);

  return (rows[0]?.sortOrder ?? -1) + 1;
}

export async function createProject(
  data: CreateProjectInput
): Promise<ActionResult<Project>> {
  try {
    const session = await requireSession();

    const parsed = createProjectSchema.safeParse(data);
    if (!parsed.success) return validationResult(parsed.error);

    const workspaceId = parsed.data.workspaceId ?? null;
    if (workspaceId) {
      await requireWorkspaceAccess(workspaceId, { write: true });
    }

    const inserted = await db
      .insert(projects)
      .values({
        userId: session.uid,
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        icon: parsed.data.icon ?? "",
        color: parsed.data.color ?? "#6b7280",
        sortOrder: await getNextSortOrder(session.uid),
        isDefault: false,
        workspaceId,
      })
      .returning();

    revalidatePath("/dashboard", "layout");
    return { success: true, data: mapProject(inserted[0]!) };
  } catch (error) {
    return toActionError(error);
  }
}

export async function updateProject(
  id: string,
  data: Partial<CreateProjectInput>
): Promise<ActionResult<ManageResult>> {
  try {
    const parsed = createProjectSchema.partial().safeParse(data);
    if (!parsed.success) return validationResult(parsed.error);

    const { name, description, icon, color } = parsed.data;
    const result = await manageProject(id, {
      action: "project_update",
      name,
      description,
      icon,
      color,
    });

    revalidatePath("/dashboard", "layout");
    return { success: true, data: result };
  } catch (error) {
    return toActionError(error);
  }
}

export async function deleteProject(
  id: string
): Promise<ActionResult<ManageResult>> {
  try {
    const result = await manageProject(id, { action: "project_delete" });

    revalidatePath("/dashboard", "layout");
    return { success: true, data: result };
  } catch (error) {
    return toActionError(error);
  }
}
