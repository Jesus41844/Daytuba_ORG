"use client";

import { attempt } from "@/lib/attempt";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Inbox } from "lucide-react";

import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/errors";
import { resolveApproval, respondInvitation } from "../actions";
import type { getPendingRequests } from "../queries";
import { ROLE_LABELS } from "../role-labels";

type Requests = Awaited<ReturnType<typeof getPendingRequests>>;
type Change = Pick<
  Requests["sent"][number],
  "action" | "targetName" | "role" | "name"
>;

export function describeChange({ action, targetName, role, name }: Change) {
  const target = targetName ?? "un miembro";
  const roleLabel = role ? ROLE_LABELS[role] : "Miembro";
  switch (action) {
    case "invite":
      return `invitar a ${target} como ${roleLabel}`;
    case "member_role":
      return `cambiar a ${target} a ${roleLabel}`;
    case "member_remove":
      return `quitar a ${target}`;
    case "project_update":
      return name ? `cambiar el proyecto a "${name}"` : "editar el proyecto";
    case "project_delete":
      return "eliminar el proyecto";
  }
}

function Row({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-border/60 p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 break-words">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </div>
      {children && <div className="flex shrink-0 gap-2">{children}</div>}
    </li>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <ul className="flex flex-col gap-2">{children}</ul>
    </section>
  );
}

export function RequestsList({ invitations, approvals, sent }: Requests) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<ActionResult>, onSuccess: () => void) {
    startTransition(async () => {
      const result = await attempt(action());
      if (!result.success) {
        toast.add({
          title: "No se pudo completar",
          description: result.error,
          type: "error",
        });
        router.refresh();
        return;
      }
      onSuccess();
    });
  }

  function respond(projectId: string, accept: boolean) {
    run(
      () => respondInvitation(projectId, accept),
      () => {
        if (accept) router.push(`/dashboard/projects/${projectId}`);
        router.refresh();
      }
    );
  }

  function resolve(approval: Requests["approvals"][number], approve: boolean) {
    if (
      approve &&
      approval.action === "project_delete" &&
      !window.confirm(
        `¿Eliminar "${approval.projectName}" para todo el equipo? Las tareas no se borran: quedan sin proyecto.`
      )
    ) {
      return;
    }
    run(
      () => resolveApproval(approval.id, approve),
      () => router.refresh()
    );
  }

  if (!invitations.length && !approvals.length && !sent.length) {
    return (
      <EmptyState
        icon={Inbox}
        title="Nada pendiente"
        description="Aquí aparecerán tus invitaciones y las solicitudes por aprobar."
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {invitations.length > 0 && (
        <Section title="Invitaciones">
          {invitations.map((invitation) => (
            <Row
              key={invitation.projectId}
              title={invitation.projectName}
              detail={`${invitation.invitedByName} te invita como ${ROLE_LABELS[invitation.role]}`}
            >
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => respond(invitation.projectId, true)}
              >
                Aceptar
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => respond(invitation.projectId, false)}
              >
                Rechazar
              </Button>
            </Row>
          ))}
        </Section>
      )}

      {approvals.length > 0 && (
        <Section title="Por aprobar">
          {approvals.map((approval) => (
            <Row
              key={approval.id}
              title={`${approval.requestedByName} quiere ${describeChange(approval)}`}
              detail={approval.projectName}
            >
              <Button
                size="sm"
                disabled={isPending}
                onClick={() => resolve(approval, true)}
              >
                Aprobar
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={isPending}
                onClick={() => resolve(approval, false)}
              >
                Rechazar
              </Button>
            </Row>
          ))}
        </Section>
      )}

      {sent.length > 0 && (
        <Section title="Enviadas">
          {sent.map((request) => (
            <Row
              key={request.id}
              title={`Pediste ${describeChange(request)}`}
              detail={`${request.projectName} · En espera del owner`}
            />
          ))}
        </Section>
      )}
    </div>
  );
}
