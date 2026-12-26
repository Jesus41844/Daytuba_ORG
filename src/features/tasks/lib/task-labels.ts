import type { TaskPriority, TaskStatus } from "@/types";

export const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "Pendiente",
  in_progress: "En progreso",
  review: "En revisión",
  completed: "Completada",
  cancelled: "Cancelada",
};

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "Baja",
  medium: "Media",
  high: "Alta",
  urgent: "Urgente",
};

export const PRIORITY_STYLES: Record<TaskPriority, string> = {
  urgent:
    "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-400 ring-1 ring-red-200/50 dark:ring-red-500/20",
  high:
    "bg-orange-50 text-orange-700 dark:bg-orange-500/15 dark:text-orange-400 ring-1 ring-orange-200/50 dark:ring-orange-500/20",
  medium:
    "bg-yellow-50 text-yellow-700 dark:bg-yellow-500/15 dark:text-yellow-400 ring-1 ring-yellow-200/50 dark:ring-yellow-500/20",
  low: "bg-muted text-muted-foreground ring-1 ring-border/50",
};
