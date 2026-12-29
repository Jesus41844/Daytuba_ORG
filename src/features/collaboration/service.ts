import { and, eq, isNull, ne, or } from "drizzle-orm";

import { db } from "@/db";
import {
  projectApprovals,
  projectInvitations,
  projectMembers,
  projects,
  tasks,
  users,
} from "@/db/schema";
import type { ProjectRow } from "@/db/schema";
import { createNotification } from "@/features/notifications/service";
import { requireProjectManager } from "@/lib/access";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/errors";
import { sendPushNotification } from "@/lib/push";
import { escapeHtml, getAppBaseUrl } from "@/lib/reminders";
import type { AuthUser } from "@/lib/auth/session";
import type {
  AppNotification,
  ManageResult,
  ProjectMemberRole,
} from "@/types";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type Operation =
  | { action: "invite"; targetUserId: string; role: ProjectMemberRole }
  | { action: "member_role"; targetUserId: string; role: ProjectMemberRole }
  | { action: "member_remove"; targetUserId: string }
  | {
      action: "project_update";
      name?: string;
      color?: string;
      description?: string;
      icon?: string;
    }
  | { action: "project_delete" };

export const ROLE_LABELS: Record<ProjectMemberRole, string> = {
  co_owner: "co-owner",
  member: "miembro",
  viewer: "lector",
};

export type Notice = {
  userId: string;
  type: AppNotification["type"];
  title: string;
  body: string;
  url?: string;
};

async function emailInvite(userId: string, title: string, body: string) {
  if (!isEmailConfigured()) return;
  try {
    const [target] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!target) return;
    const url = `${getAppBaseUrl()}/dashboard/requests`;
    await sendEmail({
      to: target.email,
      subject: title,
      text: `${title}\n${body}\n\nRespóndela en Daytuba Tasks: ${url}`,
      html: `
<h2>Invitación</h2>
<p><strong>${escapeHtml(title)}</strong></p>
<p>${escapeHtml(body)}</p>
<p><a href="${url}">Ver la invitación en Daytuba Tasks</a></p>
`,
    });
  } catch (error) {
    console.error("No se pudo enviar la invitación por correo", error);
  }
}

/** Se llama después de confirmar la transacción y nunca rompe el flujo. */
export async function notify(actor: AuthUser, notice: Notice | null) {
  if (!notice || notice.userId === actor.uid) return;
  const url = notice.url ?? "/dashboard/requests";
  const actorName = actor.displayName || actor.email;
  const title =
    notice.type === "invite" ? `${actorName} te invitó a un proyecto` : notice.title;
  try {
    await createNotification({
      ...notice,
      title,
      url,
      actorId: actor.uid,
      actorName,
    });
    await sendPushNotification(notice.userId, {
      title,
      body: notice.body,
      url,
    });
  } catch (error) {
    console.error("No se pudo notificar", error);
  }
  if (notice.type === "invite") {
    await emailInvite(notice.userId, title, notice.body);
  }
}

/** Bloquea la fila para serializar los cambios de miembros de un proyecto. */
export async function lockProject(
  tx: Tx,
  projectId: string
): Promise<ProjectRow> {
  const [project] = await tx
    .select()
    .from(projects)
    .where(eq(projects.id, projectId))
    .for("update");
  if (!project) throw new NotFoundError("El proyecto");
  return project;
}

function memberWhere(projectId: string, userId: string) {
  return and(
    eq(projectMembers.projectId, projectId),
    eq(projectMembers.userId, userId)
  );
}

export function dropApprovalsOf(tx: Tx, projectId: string, userId: string) {
  return tx
    .delete(projectApprovals)
    .where(
      and(
        eq(projectApprovals.projectId, projectId),
        or(
          eq(projectApprovals.requestedBy, userId),
          eq(projectApprovals.targetUserId, userId)
        )
      )
    );
}

/** Limpieza común al quitar, salirse o dejar la propiedad. */
export async function releaseFromProject(
  tx: Tx,
  projectId: string,
  userId: string,
  ownerId: string
) {
  const own = and(eq(tasks.projectId, projectId), eq(tasks.userId, userId));
  const updatedAt = new Date();

  await tx
    .update(tasks)
    .set({ assigneeId: null, assigneeName: "", updatedAt })
    .where(
      and(eq(tasks.projectId, projectId), eq(tasks.assigneeId, userId))
    );
  // Las de Moodle son de su cuenta: salen del proyecto en vez de cambiar de dueño.
  await tx
    .update(tasks)
    .set({ projectId: null, updatedAt })
    .where(and(own, eq(tasks.source, "moodle")));
  await tx
    .update(tasks)
    .set({ userId: ownerId, updatedAt })
    .where(and(own, ne(tasks.source, "moodle")));
  await dropApprovalsOf(tx, projectId, userId);
}

/** Comprueba que la operación siga teniendo sentido. */
async function validateOperation(tx: Tx, project: ProjectRow, op: Operation) {
  if (op.action === "project_update" || op.action === "project_delete") return;

  const [member] = await tx
    .select({ userId: projectMembers.userId })
    .from(projectMembers)
    .where(memberWhere(project.id, op.targetUserId))
    .limit(1);

  if (op.action !== "invite") {
    if (!member) throw new NotFoundError("El miembro");
    return;
  }

  if (op.targetUserId === project.userId) {
    throw new ConflictError("Esa persona ya es owner del proyecto");
  }
  if (member) {
    throw new ConflictError("El usuario ya es miembro de este proyecto");
  }
  const [invited] = await tx
    .select({ userId: projectInvitations.userId })
    .from(projectInvitations)
    .where(
      and(
        eq(projectInvitations.projectId, project.id),
        eq(projectInvitations.userId, op.targetUserId)
      )
    )
    .limit(1);
  if (invited) {
    throw new ConflictError("El usuario ya tiene una invitación pendiente");
  }
}

/** Ejecuta la operación y devuelve el aviso para la persona afectada. */
export async function applyOperation(
  tx: Tx,
  project: ProjectRow,
  op: Operation,
  actorId: string
): Promise<Notice | null> {
  await validateOperation(tx, project, op);

  switch (op.action) {
    case "invite":
      await tx.insert(projectInvitations).values({
        projectId: project.id,
        userId: op.targetUserId,
        role: op.role,
        invitedBy: actorId,
      });
      return {
        userId: op.targetUserId,
        type: "invite",
        title: "Te invitaron a un proyecto",
        body: `"${project.name}" como ${ROLE_LABELS[op.role]}`,
      };
    case "member_role":
      await tx
        .update(projectMembers)
        .set({ role: op.role, updatedAt: new Date() })
        .where(memberWhere(project.id, op.targetUserId));
      return {
        userId: op.targetUserId,
        type: "info",
        title: "Cambió tu rol en un proyecto",
        body: `"${project.name}": ahora eres ${ROLE_LABELS[op.role]}`,
        url: `/dashboard/projects/${project.id}`,
      };
    case "member_remove": {
      const removed = await tx
        .delete(projectMembers)
        .where(memberWhere(project.id, op.targetUserId))
        .returning();
      if (!removed[0]) throw new NotFoundError("El miembro");
      await releaseFromProject(tx, project.id, op.targetUserId, project.userId);
      return {
        userId: op.targetUserId,
        type: "info",
        title: "Te quitaron de un proyecto",
        body: `"${project.name}"`,
        url: "/dashboard/projects",
      };
    }
    case "project_update":
      await tx
        .update(projects)
        .set({
          name: op.name,
          description: op.description,
          icon: op.icon,
          color: op.color,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, project.id));
      return null;
    case "project_delete":
      await tx.delete(projects).where(eq(projects.id, project.id));
      return null;
  }
}

/** El owner ejecuta al momento; el co_owner deja una solicitud. */
export async function manageProject(
  projectId: string,
  op: Operation
): Promise<ManageResult> {
  const { session, isOwner } = await requireProjectManager(projectId);

  if (!isOwner && op.action === "project_update") {
    if (op.description !== undefined || op.icon !== undefined) {
      throw new ForbiddenError(
        "Como co-owner solo puedes pedir cambiar el nombre y el color"
      );
    }
    if (op.name === undefined && op.color === undefined) {
      throw new AppError("VALIDATION_ERROR", "No hay cambios que solicitar");
    }
  }

  const notice = await db.transaction(async (tx) => {
    const project = await lockProject(tx, projectId);

    if (isOwner) {
      // Pudo dejar la propiedad entre la comprobación y el bloqueo.
      if (project.userId !== session.uid) throw new ForbiddenError();
      return applyOperation(tx, project, op, session.uid);
    }

    await validateOperation(tx, project, op);
    const targetUserId = "targetUserId" in op ? op.targetUserId : null;
    const [duplicate] = await tx
      .select({ id: projectApprovals.id })
      .from(projectApprovals)
      .where(
        and(
          eq(projectApprovals.projectId, projectId),
          eq(projectApprovals.requestedBy, session.uid),
          eq(projectApprovals.action, op.action),
          targetUserId
            ? eq(projectApprovals.targetUserId, targetUserId)
            : isNull(projectApprovals.targetUserId)
        )
      )
      .limit(1);
    if (duplicate) {
      throw new ConflictError("Ya hay una solicitud igual pendiente");
    }

    await tx.insert(projectApprovals).values({
      projectId,
      requestedBy: session.uid,
      action: op.action,
      targetUserId,
      role: "role" in op ? op.role : null,
      name: "name" in op ? (op.name ?? null) : null,
      color: "color" in op ? (op.color ?? null) : null,
    });

    const [requester] = await tx
      .select({ displayName: users.displayName, email: users.email })
      .from(users)
      .where(eq(users.id, session.uid))
      .limit(1);
    return {
      userId: project.userId,
      type: "approval" as const,
      title: "Solicitud pendiente de tu aprobación",
      body: `${requester?.displayName || requester?.email || "Un co-owner"} en "${project.name}"`,
    };
  });

  await notify(session, notice);
  return { status: isOwner ? "done" : "pending" };
}
