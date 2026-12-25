"use server";

import { asc, eq } from "drizzle-orm";

import { db } from "@/db";
import { projectMembers, projects, users } from "@/db/schema";
import { requireProjectAccess } from "@/lib/access";
import type { ProjectMemberRole } from "@/types";

export type ProjectMemberProfile = {
  userId: string;
  email: string;
  displayName: string;
  role: ProjectMemberRole | "owner";
  joinedAt: Date;
};

export async function getProjectMembers(
  projectId: string
): Promise<ProjectMemberProfile[]> {
  await requireProjectAccess(projectId);

  const [ownerRows, memberRows] = await Promise.all([
    db
      .select({
        userId: projects.userId,
        email: users.email,
        displayName: users.displayName,
        joinedAt: projects.createdAt,
      })
      .from(projects)
      .innerJoin(users, eq(users.id, projects.userId))
      .where(eq(projects.id, projectId))
      .limit(1),
    db
      .select({
        userId: projectMembers.userId,
        email: users.email,
        displayName: users.displayName,
        role: projectMembers.role,
        joinedAt: projectMembers.createdAt,
      })
      .from(projectMembers)
      .innerJoin(users, eq(users.id, projectMembers.userId))
      .where(eq(projectMembers.projectId, projectId))
      .orderBy(asc(projectMembers.createdAt)),
  ]);

  const owner = ownerRows[0];
  const members: ProjectMemberProfile[] = memberRows.map((row) => ({
    userId: row.userId,
    email: row.email,
    displayName: row.displayName,
    role: row.role as ProjectMemberRole,
    joinedAt: row.joinedAt,
  }));

  if (owner && !members.some((m) => m.userId === owner.userId)) {
    members.unshift({
      userId: owner.userId,
      email: owner.email,
      displayName: owner.displayName,
      role: "owner" as const,
      joinedAt: owner.joinedAt,
    });
  }

  return members;
}
