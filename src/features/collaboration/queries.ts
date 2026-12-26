"use server";

import { asc, desc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";

import { db } from "@/db";
import {
  projectApprovals,
  projectInvitations,
  projectMembers,
  projects,
  users,
} from "@/db/schema";
import {
  getAccessibleProjects,
  getProjectRole,
  requireProjectAccess,
} from "@/lib/access";
import { requireSession } from "@/lib/auth/session";
import type { ProjectMemberRole, ProjectRole } from "@/types";

export type ProjectMemberProfile = {
  userId: string;
  email: string;
  displayName: string;
  role: ProjectRole;
  joinedAt: Date;
};

export async function getProjectMembers(
  projectId: string
): Promise<ProjectMemberProfile[]> {
  await requireProjectAccess(z.string().min(1).parse(projectId));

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
  const members: ProjectMemberProfile[] = memberRows.filter(
    (row) => row.userId !== owner?.userId
  );
  if (owner) members.unshift({ ...owner, role: "owner" });

  return members;
}

export async function getProjectInvitations(projectId: string): Promise<
  {
    userId: string;
    email: string;
    displayName: string;
    role: ProjectMemberRole;
  }[]
> {
  const session = await requireSession();
  const role = await getProjectRole(
    z.string().min(1).parse(projectId),
    session.uid
  );
  if (role !== "owner" && role !== "co_owner") return [];

  return db
    .select({
      userId: projectInvitations.userId,
      email: users.email,
      displayName: users.displayName,
      role: projectInvitations.role,
    })
    .from(projectInvitations)
    .innerJoin(users, eq(users.id, projectInvitations.userId))
    .where(eq(projectInvitations.projectId, projectId))
    .orderBy(asc(projectInvitations.createdAt));
}

export async function getPendingRequests() {
  const session = await requireSession();
  const requester = alias(users, "requester");
  const target = alias(users, "target");

  const approvalFields = {
    id: projectApprovals.id,
    projectId: projectApprovals.projectId,
    projectName: projects.name,
    action: projectApprovals.action,
    requestedByName: requester.displayName,
    requestedByEmail: requester.email,
    targetDisplayName: target.displayName,
    targetEmail: target.email,
    role: projectApprovals.role,
    name: projectApprovals.name,
    color: projectApprovals.color,
  };
  const approvalRows = (where: ReturnType<typeof eq>) =>
    db
      .select(approvalFields)
      .from(projectApprovals)
      .innerJoin(projects, eq(projects.id, projectApprovals.projectId))
      .innerJoin(requester, eq(requester.id, projectApprovals.requestedBy))
      .leftJoin(target, eq(target.id, projectApprovals.targetUserId))
      .where(where)
      .orderBy(desc(projectApprovals.createdAt));

  const [invitations, approvals, sent] = await Promise.all([
    db
      .select({
        projectId: projectInvitations.projectId,
        projectName: projects.name,
        role: projectInvitations.role,
        invitedByName: users.displayName,
        invitedByEmail: users.email,
      })
      .from(projectInvitations)
      .innerJoin(projects, eq(projects.id, projectInvitations.projectId))
      .leftJoin(users, eq(users.id, projectInvitations.invitedBy))
      .where(eq(projectInvitations.userId, session.uid))
      .orderBy(desc(projectInvitations.createdAt)),
    approvalRows(eq(projects.userId, session.uid)),
    approvalRows(eq(projectApprovals.requestedBy, session.uid)),
  ]);

  return {
    invitations: invitations.map(({ invitedByEmail, ...row }) => ({
      ...row,
      invitedByName: row.invitedByName || invitedByEmail || "",
    })),
    approvals: approvals.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      projectName: row.projectName,
      action: row.action,
      requestedByName: row.requestedByName || row.requestedByEmail,
      targetName: row.targetDisplayName || row.targetEmail || null,
      role: row.role,
      name: row.name,
      color: row.color,
    })),
    sent: sent.map((row) => ({
      id: row.id,
      projectName: row.projectName,
      action: row.action,
      targetName: row.targetDisplayName || row.targetEmail || null,
      role: row.role,
      name: row.name,
    })),
  };
}

export async function getMyProjectRoles(): Promise<
  Record<string, ProjectRole>
> {
  const session = await requireSession();
  const accessible = await getAccessibleProjects(session.uid);
  return Object.fromEntries(accessible.map(({ id, role }) => [id, role]));
}
