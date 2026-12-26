"use client";

import { attempt } from "@/lib/attempt";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Trash2, UserPlus, Users, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import type { ActionResult } from "@/lib/errors";
import type {
  ManageResult,
  Project,
  ProjectMemberRole,
  ProjectRole,
} from "@/types";
import {
  getProjectInvitations,
  getProjectMembers,
  type ProjectMemberProfile,
} from "../queries";
import {
  cancelInvitation,
  inviteMember,
  leaveProject,
  removeMember,
  updateMemberRole,
} from "../actions";
import { ROLE_LABELS } from "../role-labels";

const MEMBER_ROLES: ProjectMemberRole[] = ["co_owner", "member", "viewer"];

type Invitation = Awaited<ReturnType<typeof getProjectInvitations>>[number];

function RoleSelect({
  value,
  onChange,
  label,
  disabled,
}: {
  value: ProjectMemberRole;
  onChange: (role: ProjectMemberRole) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <Select
      items={ROLE_LABELS}
      value={value}
      onValueChange={(next) => next && onChange(next as ProjectMemberRole)}
    >
      <SelectTrigger size="sm" aria-label={label} disabled={disabled}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {MEMBER_ROLES.map((role) => (
          <SelectItem key={role} value={role}>
            {ROLE_LABELS[role]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function RoleBadge({ role }: { role: ProjectRole }) {
  return (
    <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {ROLE_LABELS[role]}
    </span>
  );
}

function Person({
  displayName,
  email,
}: {
  displayName: string;
  email: string;
}) {
  return (
    <>
      <Avatar className="size-7">
        <AvatarFallback className="text-[10px]">
          {(displayName || email).slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{displayName || email}</p>
        <p className="truncate text-xs text-muted-foreground">{email}</p>
      </div>
    </>
  );
}

type ShareProjectDialogProps = {
  project: Project;
  role: ProjectRole;
  currentUserId: string;
};

export function ShareProjectDialog({
  project,
  role,
  currentUserId,
}: ShareProjectDialogProps) {
  const router = useRouter();
  const isOwner = role === "owner";
  const canManage = isOwner || role === "co_owner";

  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<ProjectMemberProfile[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<ProjectMemberRole>("member");
  const [newOwnerId, setNewOwnerId] = useState("");

  const successors = members.filter(
    (m) => m.userId !== currentUserId && m.role !== "viewer"
  );

  function load() {
    return Promise.all([
      getProjectMembers(project.id),
      canManage ? getProjectInvitations(project.id) : [],
    ])
      .then(([nextMembers, nextInvitations]) => {
        setMembers(nextMembers);
        setInvitations(nextInvitations);
      })
      .catch(() => setError("No se pudieron cargar los miembros"))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (open) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, project.id]);

  function handleOpenChange(next: boolean) {
    if (next) {
      setLoading(true);
      setError(null);
    }
    setOpen(next);
  }

  function run<T>(
    action: () => Promise<ActionResult<T>>,
    onSuccess: (data: T) => void
  ) {
    setError(null);
    startTransition(async () => {
      const result = await attempt(action());
      if (!result.success) {
        setError(result.errors?.email?.[0] ?? result.error);
        return;
      }
      onSuccess(result.data);
    });
  }

  function manage(
    action: () => Promise<ActionResult<ManageResult>>,
    doneMessage: string,
    after?: () => void
  ) {
    run(action, ({ status }) => {
      toast.add({
        title:
          status === "pending" ? "Solicitud enviada al owner" : doneMessage,
        type: "success",
      });
      after?.();
      void load();
      router.refresh();
    });
  }

  function handleInvite() {
    if (!email.trim() || isPending) return;
    manage(
      () =>
        inviteMember({
          projectId: project.id,
          email: email.trim(),
          role: inviteRole,
        }),
      "Invitación enviada",
      () => setEmail("")
    );
  }

  function handleRemove(memberUserId: string, name: string) {
    if (!window.confirm(`¿Quitar a ${name} del proyecto?`)) return;
    manage(() => removeMember(project.id, memberUserId), "Miembro quitado");
  }

  function handleCancelInvitation(userId: string) {
    run(
      () => cancelInvitation(project.id, userId),
      () => {
        toast.add({ title: "Invitación cancelada", type: "success" });
        void load();
      }
    );
  }

  function handleLeave() {
    if (!window.confirm(`¿Salir del proyecto "${project.name}"?`)) return;
    run(
      () => leaveProject(project.id, isOwner ? newOwnerId : undefined),
      () => {
        toast.add({ title: "Saliste del proyecto", type: "success" });
        setOpen(false);
        router.push("/dashboard/projects");
        router.refresh();
      }
    );
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            title="Miembros del proyecto"
            aria-label={`Miembros del proyecto ${project.name}`}
          >
            <Users className="size-3.5" />
          </Button>
        }
      />
      <SheetContent className="overflow-y-auto data-[side=right]:w-full">
        <SheetHeader>
          <SheetTitle>Miembros del proyecto</SheetTitle>
          <SheetDescription>
            Personas con acceso a {project.name}.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-4 p-4">
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          {role === "co_owner" && (
            <p className="text-xs text-muted-foreground">
              Tus cambios necesitan la aprobación del owner
            </p>
          )}

          {canManage && (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`invite-email-${project.id}`}>
                Email del usuario
              </Label>
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Input
                    id={`invite-email-${project.id}`}
                    type="email"
                    autoComplete="off"
                    placeholder="usuario@ejemplo.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleInvite();
                      }
                    }}
                  />
                </div>
                <RoleSelect
                  value={inviteRole}
                  onChange={setInviteRole}
                  label="Rol de acceso"
                />
              </div>
              <Button
                type="button"
                size="sm"
                disabled={isPending || !email.trim()}
                onClick={handleInvite}
              >
                {isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <UserPlus data-icon="inline-start" />
                )}
                Invitar
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-0.5 border-t pt-4">
            {loading ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Cargando miembros...
              </p>
            ) : members.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Aún no hay miembros.
              </p>
            ) : (
              members.map((member) => {
                const name = member.displayName || member.email;
                return (
                  <div
                    key={member.userId}
                    className="flex items-center gap-2 rounded-lg px-1 py-1.5"
                  >
                    <Person {...member} />
                    {canManage &&
                    member.role !== "owner" &&
                    member.userId !== currentUserId ? (
                      <div className="flex shrink-0 items-center gap-1">
                        <RoleSelect
                          value={member.role}
                          disabled={isPending}
                          label={`Rol de ${name}`}
                          onChange={(next) => {
                            if (next === member.role) return;
                            manage(
                              () =>
                                updateMemberRole({
                                  projectId: project.id,
                                  memberUserId: member.userId,
                                  role: next,
                                }),
                              "Rol actualizado"
                            );
                          }}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-7"
                          disabled={isPending}
                          onClick={() => handleRemove(member.userId, name)}
                          title="Quitar del proyecto"
                          aria-label={`Quitar a ${name}`}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <RoleBadge role={member.role} />
                    )}
                  </div>
                );
              })
            )}
          </div>

          {canManage && invitations.length > 0 && (
            <div className="flex flex-col gap-0.5 border-t pt-4">
              <h3 className="text-xs font-semibold">Invitaciones pendientes</h3>
              {invitations.map((invitation) => (
                <div
                  key={invitation.userId}
                  className="flex items-center gap-2 px-1 py-1.5"
                >
                  <Person {...invitation} />
                  <RoleBadge role={invitation.role} />
                  {isOwner && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={isPending}
                      onClick={() => handleCancelInvitation(invitation.userId)}
                      title="Cancelar invitación"
                      aria-label={`Cancelar invitación a ${invitation.displayName || invitation.email}`}
                    >
                      <X className="size-3.5" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {!loading && members.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-4">
              {isOwner && successors.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Para salir, primero invita a alguien que pueda quedar como
                  owner (no un lector) o elimina el proyecto.
                </p>
              ) : (
                <>
                  {isOwner && (
                    <>
                      <Label htmlFor={`new-owner-${project.id}`}>
                        Nuevo owner
                      </Label>
                      <select
                        id={`new-owner-${project.id}`}
                        value={newOwnerId}
                        onChange={(e) => setNewOwnerId(e.target.value)}
                        className="h-10 w-full rounded-xl border border-border/60 bg-popover px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/20"
                      >
                        <option value="">Elige un miembro</option>
                        {successors.map((m) => (
                          <option key={m.userId} value={m.userId}>
                            {m.displayName || m.email}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending || (isOwner && !newOwnerId)}
                    onClick={handleLeave}
                  >
                    <LogOut data-icon="inline-start" />
                    Salir del proyecto
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
