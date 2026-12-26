"use client";

import { attempt } from "@/lib/attempt";
import { useMemo, useState, useTransition } from "react";
import { NavLink } from "@/components/layout/nav-link";
import {
  Check,
  ChevronDown,
  Folder,
  Inbox,
  Loader2,
  Link,
  Pencil,
  Plus,
  Trash2,
  Unlink,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import type { Project, ProjectRole, TaskSummary } from "@/types";
import { createProject, updateProject, deleteProject } from "../actions";
import { unlinkMoodleProject } from "@/features/moodle/actions";
import { TaskCard } from "@/features/tasks/components/task-card";
import {
  ShowMoreButton,
  useVisibleCount,
} from "@/features/tasks/components/show-more";
import { ShareProjectDialog } from "@/features/collaboration/components/share-project-dialog";

function toastError(title: string, description: string) {
  toast.add({ title, description, type: "error" });
}

function toastPending() {
  toast.add({ title: "Solicitud enviada al owner", type: "success" });
}

const PER_PROJECT = 5;

const PROJECT_COLORS = [
  "#6366f1",
  "#8b5cf6",
  "#ec4899",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#14b8a6",
  "#06b6d4",
  "#3b82f6",
  "#a855f7",
  "#f43f5e",
];

type ProjectListProps = {
  projects: Project[];
  tasks: TaskSummary[];
  currentUserId: string;
  roles: Record<string, ProjectRole>;
  workspaceId?: string | null;
  canManageWorkspace?: boolean;
};

export function ProjectList({
  projects,
  tasks,
  currentUserId,
  roles,
  workspaceId = null,
  canManageWorkspace = true,
}: ProjectListProps) {
  const [unassignedLimit, showMoreUnassigned] = useVisibleCount(PER_PROJECT);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState("");
  const [isPending, startTransition] = useTransition();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editColor, setEditColor] = useState("");
  const [deletePendingId, setDeletePendingId] = useState<string | null>(null);
  const [unlinkPendingId, setUnlinkPendingId] = useState<string | null>(null);

  const tasksByProject = useMemo(() => {
    const map = new Map<string, TaskSummary[]>();
    for (const task of tasks) {
      const key = task.projectId ?? "__unassigned__";
      const group = map.get(key);
      if (group) {
        group.push(task);
      } else {
        map.set(key, [task]);
      }
    }
    return map;
  }, [tasks]);

  function toggleCollapsed(id: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  function handleAddProject(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;

    startTransition(async () => {
      const result = await attempt(
        createProject({
          name: name.trim(),
          workspaceId: workspaceId ?? null,
        })
      );
      if (!result.success) {
        toastError(
          "No se pudo crear el proyecto",
          result.errors?.name?.[0] ?? result.error
        );
        return;
      }
      setName("");
      setIsAdding(false);
    });
  }

  function startEditing(project: Project) {
    setEditingId(project.id);
    setEditName(project.name);
    setEditColor(project.color);
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditColor("");
  }

  function handleUpdate(projectId: string) {
    if (!editName.trim()) return;
    startTransition(async () => {
      const result = await attempt(
        updateProject(projectId, {
          name: editName.trim(),
          color: editColor,
        })
      );
      if (!result.success) {
        toastError(
          "No se pudo editar el proyecto",
          result.errors?.name?.[0] ?? result.error
        );
        return;
      }
      if (result.data.status === "pending") toastPending();
      cancelEditing();
    });
  }

  function handleDelete(project: Project) {
    const question =
      roles[project.id] === "owner"
        ? `¿Eliminar "${project.name}" para todo el equipo? Las tareas no se borran: quedan sin proyecto.`
        : `Se enviará una solicitud al owner para eliminar "${project.name}". ¿Continuar?`;
    if (!window.confirm(question)) return;

    setDeletePendingId(project.id);
    startTransition(async () => {
      const result = await attempt(deleteProject(project.id));
      setDeletePendingId(null);
      if (!result.success) {
        toastError("No se pudo eliminar el proyecto", result.error);
        return;
      }
      if (result.data.status === "pending") toastPending();
    });
  }

  function handleUnlink(projectId: string) {
    if (
      !window.confirm(
        "¿Desvincular de Moodle? El proyecto se mantiene, pero dejará de sincronizarse."
      )
    ) {
      return;
    }
    setUnlinkPendingId(projectId);
    startTransition(async () => {
      const result = await attempt(unlinkMoodleProject(projectId));
      setUnlinkPendingId(null);
      if (!result.success) {
        toastError("No se pudo desvincular de Moodle", result.error);
        return;
      }
    });
  }

  function renderGroup(
    id: string,
    label: string,
    color: string | null,
    groupTasks: TaskSummary[],
    project?: Project
  ) {
    const isCollapsed = collapsed.has(id);
    const role = project ? roles[project.id] : undefined;
    const canManage = role === "owner" || role === "co_owner";

    return (
      <section key={id} className="flex flex-col gap-2">
        <div className="flex items-center gap-2 rounded-lg px-1 py-1.5 hover:bg-muted/50">
          <button
            type="button"
            onClick={() => toggleCollapsed(id)}
            className="shrink-0 rounded-md p-1 text-muted-foreground transition-colors hover:text-foreground"
            aria-expanded={!isCollapsed}
            aria-label={`Tareas de ${label}`}
          >
            <ChevronDown
              className={cn(
                "size-4 transition-transform",
                isCollapsed && "-rotate-90"
              )}
            />
          </button>
          {project ? (
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color ?? "#6b7280" }}
            />
          ) : (
            <Inbox className="size-4 shrink-0 text-muted-foreground" />
          )}

          {editingId === id ? (
            <form
              className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                handleUpdate(id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") cancelEditing();
              }}
            >
              <Input
                aria-label="Nombre del proyecto"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="h-7 w-48 text-sm"
                autoFocus
              />
              <div className="flex gap-0.5">
                {PROJECT_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    className="size-4 rounded-full border-2 transition-transform hover:scale-110"
                    style={{
                      backgroundColor: c,
                      borderColor:
                        editColor === c ? "currentColor" : "transparent",
                    }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                disabled={isPending || !editName.trim()}
                type="submit"
                aria-label="Guardar"
              >
                <Check className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0"
                type="button"
                onClick={cancelEditing}
                aria-label="Cancelar"
              >
                <X className="size-3.5" />
              </Button>
            </form>
          ) : (
            <>
              {project ? (
                <NavLink
                  href={`/dashboard/projects/${id}`}
                  className="min-w-0 text-sm font-medium wrap-anywhere hover:text-primary hover:underline"
                >
                  {label}
                </NavLink>
              ) : (
                <span className="text-sm font-medium">{label}</span>
              )}
              {project?.moodleCourseId && (
                <span title="Vinculado a Moodle">
                  <Link className="size-3 shrink-0 text-muted-foreground" />
                </span>
              )}
              <Badge
                variant="secondary"
                className="ml-auto"
                aria-label={`${groupTasks.length} ${groupTasks.length === 1 ? "tarea" : "tareas"}`}
              >
                {groupTasks.length}
              </Badge>
            </>
          )}

          {editingId !== id && project && role && (
            <div className="flex shrink-0 gap-0.5">
              {role === "owner" && project.moodleCourseId && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-7"
                  disabled={isPending && unlinkPendingId === id}
                  onClick={() => handleUnlink(id)}
                  title="Desvincular de Moodle (el proyecto se mantiene)"
                  aria-label={`Desvincular proyecto ${label} de Moodle`}
                >
                  {unlinkPendingId === id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Unlink className="size-3.5" />
                  )}
                </Button>
              )}
              <ShareProjectDialog
                project={project}
                role={role}
                currentUserId={currentUserId}
              />
              {canManage && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    onClick={() => startEditing(project)}
                    aria-label={`Editar proyecto ${label}`}
                  >
                    <Pencil className="size-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7"
                    disabled={isPending && deletePendingId === id}
                    onClick={() => handleDelete(project)}
                    aria-label={`Eliminar proyecto ${label}`}
                  >
                    {deletePendingId === id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </Button>
                </>
              )}
            </div>
          )}
        </div>

        {!isCollapsed && (
          <div className="grid gap-3 pl-6 sm:grid-cols-2 xl:grid-cols-3">
            {groupTasks.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {project
                  ? "No hay tareas en este proyecto."
                  : "Crea un proyecto para agrupar tus tareas."}
              </p>
            ) : (
              groupTasks
                .slice(0, project ? PER_PROJECT : unassignedLimit)
                .map((task) => <TaskCard key={task.id} task={task} />)
            )}
          </div>
        )}
        {!isCollapsed && project && groupTasks.length > PER_PROJECT && (
          <NavLink
            href={`/dashboard/projects/${project.id}`}
            className="self-start pl-6 text-sm font-medium text-primary hover:underline"
          >
            Ver las {groupTasks.length} tareas
          </NavLink>
        )}
        {!isCollapsed && !project && (
          <ShowMoreButton
            shown={Math.min(unassignedLimit, groupTasks.length)}
            total={groupTasks.length}
            onClick={showMoreUnassigned}
          />
        )}
      </section>
    );
  }

  const unassigned = tasksByProject.get("__unassigned__") ?? [];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Proyectos</h2>
        {!isAdding && canManageWorkspace && (
          <Button size="sm" variant="outline" onClick={() => setIsAdding(true)}>
            <Plus data-icon="inline-start" />
            Añadir proyecto
          </Button>
        )}
      </div>

      {isAdding && canManageWorkspace && (
        <form onSubmit={handleAddProject} className="flex items-center gap-2">
          <div className="relative flex-1 sm:max-w-xs">
            <Folder className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-label="Nombre del proyecto"
              placeholder="Nombre del proyecto"
              autoFocus
              className="pl-8"
            />
          </div>
          <Button type="submit" size="sm" disabled={isPending || !name.trim()}>
            {isPending && <Loader2 className="size-4 animate-spin" />}
            Crear
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => {
              setIsAdding(false);
              setName("");
            }}
            aria-label="Cancelar"
          >
            <X className="size-4" />
          </Button>
        </form>
      )}

      {projects.map((project) =>
        renderGroup(
          project.id,
          project.name,
          project.color,
          tasksByProject.get(project.id) ?? [],
          project
        )
      )}

      {(unassigned.length > 0 || projects.length === 0) &&
        renderGroup("__unassigned__", "Sin proyecto", null, unassigned)}
    </div>
  );
}
