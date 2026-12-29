"use client";

import { attempt } from "@/lib/attempt";
import { categoryStyle } from "@/features/categories/lib/category-style";
import { useState, useTransition } from "react";
import { NavLink } from "@/components/layout/nav-link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BellRing,
  Ellipsis,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { applyTaskStatusChange } from "@/lib/offline-queue";
import { deleteTask, restoreTask, updateTask } from "../actions";
import { DueDate } from "./due-date";
import {
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
} from "../lib/task-labels";
import type { Category, Project, TaskSummary } from "@/types";

type TaskCardProps = {
  task: TaskSummary;
  project?: Project;
  categories?: Category[];
  onEdit?: (id: string) => void;
  /** Sin permiso de edición: la tarjeta solo abre la tarea. */
  readOnly?: boolean;
};

export function TaskCard({
  task,
  project,
  categories = [],
  onEdit,
  readOnly = false,
}: TaskCardProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [local, setLocal] = useState<Pick<
    TaskSummary,
    "status" | "updatedAt"
  > | null>(null);
  // Si la tarea cambió en el servidor, vale lo que diga el servidor.
  const status =
    local?.updatedAt === task.updatedAt ? local.status : task.status;

  const href = `/dashboard/tasks/${task.id}`;
  function handleToggleComplete() {
    const newStatus = status === "completed" ? "pending" : "completed";
    setLocal({ status: newStatus, updatedAt: task.updatedAt });

    startTransition(async () => {
      const outcome = await applyTaskStatusChange(task, newStatus);
      if (outcome.outcome === "applied") {
        // En transición: se suelta a la vez que llegan los datos nuevos, sin parpadeo.
        startTransition(() => setLocal(null));
      } else if (outcome.outcome === "queued") {
        toast.add({
          title: "Cambio guardado sin conexión",
          description: "Se sincronizará cuando vuelva la conexión.",
          type: "warning",
        });
      } else {
        setLocal(null);
        toast.add({
          title: "No se pudo actualizar la tarea",
          description: outcome.message,
          type: "error",
        });
      }
    });
  }

  function handleToggleArchive() {
    startTransition(async () => {
      const result = task.isArchived
        ? await attempt(restoreTask(task.id))
        : await attempt(updateTask(task.id, { isArchived: true }));
      if (!result.success) {
        toast.add({
          title: task.isArchived
            ? "No se pudo restaurar la tarea"
            : "No se pudo archivar la tarea",
          description: result.error,
          type: "error",
        });
        return;
      }
    });
  }

  function handleDelete() {
    const question =
      task.source === "moodle"
        ? `¿Eliminar "${task.title}"? Es una tarea de Moodle: se archivará para que la sincronización no la vuelva a crear.`
        : `¿Eliminar "${task.title}"? Esta acción no se puede deshacer.`;
    if (!window.confirm(question)) return;

    startTransition(async () => {
      const result = await attempt(deleteTask(task.id));
      if (!result.success) {
        toast.add({
          title: "No se pudo eliminar la tarea",
          description: result.error,
          type: "error",
        });
        return;
      }
      if (task.source === "moodle") {
        toast.add({
          title: "Tarea archivada",
          description:
            "Las tareas de Moodle se archivan para que la sincronización no las vuelva a crear.",
          type: "success",
        });
      }
    });
  }

  return (
    <Card className="group relative gap-2 py-3 transition-colors hover:ring-primary/20">
      <NavLink
        href={href}
        aria-label={task.title}
        className="absolute inset-0 rounded-2xl"
      />
      <CardContent className="flex flex-col gap-2 px-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className={PRIORITY_STYLES[task.priority]}>
              {PRIORITY_LABELS[task.priority]}
            </Badge>
            <Badge variant="secondary">{STATUS_LABELS[status]}</Badge>
            {categories.map((category) => (
              <Badge
                key={category.id}
                variant="outline"
                className="border-transparent"
                style={categoryStyle(category.color)}
              >
                {category.name}
              </Badge>
            ))}
          </div>
          {!readOnly && !task.readOnly && (
            <div className="relative z-10 flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                disabled={isPending}
                aria-label={
                  status === "completed"
                    ? "Desmarcar como completada"
                    : "Marcar como completada"
                }
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  handleToggleComplete();
                }}
              >
                <div
                  className={cn(
                    "size-4 rounded-full border-2 transition-colors",
                    status === "completed"
                      ? "border-primary bg-primary"
                      : "border-muted-foreground/50"
                  )}
                />
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={isPending}
                      aria-label="Opciones de tarea"
                    >
                      <Ellipsis className="size-4" />
                    </Button>
                  }
                />
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() =>
                      onEdit ? onEdit(task.id) : router.push(href)
                    }
                  >
                    <Pencil />
                    Editar
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={handleToggleArchive}>
                    {task.isArchived ? <ArchiveRestore /> : <Archive />}
                    {task.isArchived ? "Restaurar" : "Archivar"}
                  </DropdownMenuItem>
                  {/* Eliminar una tarea de Moodle solo la archiva: si ya lo está, no haría nada. */}
                  {!(task.source === "moodle" && task.isArchived) && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={handleDelete}
                      >
                        <Trash2 />
                        Eliminar
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        <h3
          className={cn(
            "line-clamp-2 text-sm leading-snug font-medium wrap-anywhere",
            status === "completed" && "text-muted-foreground line-through"
          )}
        >
          {task.title}
        </h3>

        {project && (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: project.color }}
            />
            <span className="truncate">{project.name}</span>
          </span>
        )}

        {task.assigneeName && (
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <UserRound className="size-3" />
            {task.assigneeName}
          </span>
        )}

        {task.dueDate && <DueDate value={task.dueDate} status={status} />}

        {task.reminderAt &&
          status !== "completed" &&
          status !== "cancelled" && (
            <span
              suppressHydrationWarning
              className="flex items-center gap-1 text-xs text-muted-foreground"
            >
              <BellRing className="size-3" />
              {formatDate(task.reminderAt, {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          )}
      </CardContent>
    </Card>
  );
}
