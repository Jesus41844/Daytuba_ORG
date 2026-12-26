"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import {
  projectApprovals,
  projectInvitations,
  projectMembers,
  projects,
  users,
} from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { getProjectRole, requireProjectManager } from "@/lib/access";
import { hitRateLimit } from "@/lib/rate-limit";
import { toActionError } from "@/lib/action-errors";
import {
  type ActionResult,
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors";
import {
  inviteMemberSchema,
  updateMemberRoleSchema,
  type InviteMemberInput,
  type UpdateMemberRoleInput,
} from "@/lib/validations";
import type { ManageResult } from "@/types";
import {
  applyOperation,
  dropApprovalsOf,
  lockProject,
  manageProject,
  notify,
  releaseFromProject,
  type Notice,
  type Operation,
} from "./service";

const idSchema = z.string().min(1);

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const data = await fn();
    revalidatePath("/dashboard", "layout");
    return { success: true, data };
  } catch (error) {
    return toActionError(error);
  }
}

export async function inviteMember(
  data: InviteMemberInput
): Promise<ActionResult<ManageResult>> {
  return run(async () => {
    const { projectId, email, role } = inviteMemberSchema.parse(data);
    // Antes de buscar el correo, para no revelar cuentas a quien no gestiona.
    const { session } = await requireProjectManager(projectId);
    if (await hitRateLimit(`invite:${session.uid}`, 30, 60 * 60 * 1000)) {
      throw new AppError(
        "RATE_LIMITED",
        "Enviaste muchas invitaciones. Espera una hora e inténtalo de nuevo",
        429
      );
    }

    const [target] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (!target) {
      throw new AppError("NOT_FOUND", "No existe un usuario con ese email", 404);
    }
    if (target.id === session.uid) {
      throw new ConflictError("No puedes invitarte a ti mismo");
    }

    return manageProject(projectId, {
      action: "invite",
      targetUserId: target.id,
      role,
    });
  });
}

export async function cancelInvitation(
  projectId: string,
  userId: string
): Promise<ActionResult> {
  return run(async () => {
    idSchema.parse(projectId);
    idSchema.parse(userId);
    const { isOwner } = await requireProjectManager(projectId);
    if (!isOwner) {
      throw new ForbiddenError("Solo el owner puede cancelar invitaciones");
    }

    const removed = await db
      .delete(projectInvitations)
      .where(
        and(
          eq(projectInvitations.projectId, projectId),
          eq(projectInvitations.userId, userId)
        )
      )
      .returning();
    if (!removed[0]) throw new NotFoundError("La invitación");
  });
}

export async function updateMemberRole(
  data: UpdateMemberRoleInput
): Promise<ActionResult<ManageResult>> {
  return run(async () => {
    const { projectId, memberUserId, role } = updateMemberRoleSchema.parse(data);
    return manageProject(projectId, {
      action: "member_role",
      targetUserId: memberUserId,
      role,
    });
  });
}

export async function removeMember(
  projectId: string,
  memberUserId: string
): Promise<ActionResult<ManageResult>> {
  return run(async () =>
    manageProject(idSchema.parse(projectId), {
      action: "member_remove",
      targetUserId: idSchema.parse(memberUserId),
    })
  );
}

export async function respondInvitation(
  projectId: string,
  accept: boolean
): Promise<ActionResult> {
  return run(async () => {
    idSchema.parse(projectId);
    z.boolean().parse(accept);
    const session = await requireSession();

    const notice = await db.transaction(async (tx): Promise<Notice | null> => {
      const project = await lockProject(tx, projectId);
      const [invitation] = await tx
        .delete(projectInvitations)
        .where(
          and(
            eq(projectInvitations.projectId, projectId),
            eq(projectInvitations.userId, session.uid)
          )
        )
        .returning();
      if (!invitation) throw new NotFoundError("La invitación");

      if (accept) {
        await tx
          .insert(projectMembers)
          .values({
            projectId,
            userId: session.uid,
            role: invitation.role,
            invitedBy: invitation.invitedBy,
          })
          .onConflictDoNothing();
      }

      if (!invitation.invitedBy) return null;
      return {
        userId: invitation.invitedBy,
        type: "info",
        title: accept ? "Aceptaron tu invitación" : "Rechazaron tu invitación",
        body: `${session.displayName || session.email} en "${project.name}"`,
        url: `/dashboard/projects/${projectId}`,
      };
    });

    await notify(session, notice);
  });
}

export async function resolveApproval(
  approvalId: string,
  approve: boolean
): Promise<ActionResult> {
  return run(async () => {
    idSchema.parse(approvalId);
    z.boolean().parse(approve);
    const session = await requireSession();

    const [pending] = await db
      .select({ projectId: projectApprovals.projectId })
      .from(projectApprovals)
      .where(eq(projectApprovals.id, approvalId))
      .limit(1);
    if (!pending) throw new NotFoundError("La solicitud");

    const notices = await db.transaction(async (tx) => {
      const project = await lockProject(tx, pending.projectId);
      if (project.userId !== session.uid) {
        throw new ForbiddenError(
          "Solo el owner puede resolver solicitudes"
        );
      }
      const [request] = await tx
        .delete(projectApprovals)
        .where(eq(projectApprovals.id, approvalId))
        .returning();
      if (!request) throw new NotFoundError("La solicitud");

      const result: Notice = {
        userId: request.requestedBy,
        type: "approval",
        title: approve ? "Aprobaron tu solicitud" : "Rechazaron tu solicitud",
        body: `"${project.name}"`,
      };
      if (!approve) return [result];

      const role = await getProjectRole(project.id, request.requestedBy, tx);
      if (role !== "co_owner") {
        throw new ConflictError(
          "Quien la pidió ya no es co-owner: recházala"
        );
      }
      const op = {
        action: request.action,
        targetUserId: request.targetUserId,
        role: request.role,
        name: request.name ?? undefined,
        color: request.color ?? undefined,
      } as Operation;
      const affected = await applyOperation(
        tx,
        project,
        op,
        request.requestedBy
      );
      return [result, affected];
    });

    for (const notice of notices) await notify(session, notice);
  });
}

export async function leaveProject(
  projectId: string,
  newOwnerId?: string
): Promise<ActionResult> {
  return run(async () => {
    idSchema.parse(projectId);
    idSchema.optional().parse(newOwnerId);
    const session = await requireSession();

    const notice = await db.transaction(async (tx): Promise<Notice | null> => {
      const project = await lockProject(tx, projectId);

      if (project.userId !== session.uid) {
        const left = await tx
          .delete(projectMembers)
          .where(
            and(
              eq(projectMembers.projectId, projectId),
              eq(projectMembers.userId, session.uid)
            )
          )
          .returning();
        if (!left[0]) throw new NotFoundError("El proyecto");
        await releaseFromProject(tx, projectId, session.uid, project.userId);
        return null;
      }

      const successor = newOwnerId
        ? await tx
            .delete(projectMembers)
            .where(
              and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, newOwnerId),
                ne(projectMembers.role, "viewer")
              )
            )
            .returning()
        : [];

      if (!newOwnerId || !successor[0]) {
        const candidates = await tx
          .select({ userId: projectMembers.userId })
          .from(projectMembers)
          .where(
            and(
              eq(projectMembers.projectId, projectId),
              ne(projectMembers.role, "viewer")
            )
          )
          .limit(1);
        throw new ConflictError(
          candidates[0]
            ? "Nombra como nuevo owner a un miembro del proyecto que no sea lector"
            : "No hay a quién dejar el proyecto: invita a alguien o elimina el proyecto"
        );
      }

      // El vínculo con Moodle era de la cuenta anterior.
      await tx
        .update(projects)
        .set({
          userId: newOwnerId,
          moodleCourseId: null,
          moodlePlatform: null,
          moodleUrl: null,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, projectId));
      await dropApprovalsOf(tx, projectId, newOwnerId);
      await releaseFromProject(tx, projectId, session.uid, newOwnerId);

      return {
        userId: newOwnerId,
        type: "info",
        title: "Ahora eres owner de un proyecto",
        body: `"${project.name}"`,
        url: `/dashboard/projects/${projectId}`,
      };
    });

    await notify(session, notice);
  });
}
