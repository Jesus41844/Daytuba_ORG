import { NavLink } from "@/components/layout/nav-link";
import { cn } from "@/lib/utils";
import type { TaskSummary } from "@/types";

const PRIORITY_COLORS: Record<TaskSummary["priority"], string> = {
  urgent: "bg-red-600 text-white",
  high: "bg-orange-700 text-white",
  medium: "bg-blue-600 text-white",
  low: "bg-muted-foreground/25 text-foreground",
};

/** Tarea dentro del calendario: abre su detalle. */
export function CalendarTask({ task }: { task: TaskSummary }) {
  const done = task.status === "completed" || task.status === "cancelled";
  return (
    <NavLink
      href={`/dashboard/tasks/${task.id}`}
      title={task.title}
      onClick={(event) => event.stopPropagation()}
      className={cn(
        "block min-w-0 truncate rounded-md px-1.5 py-0.5 text-[11px] leading-tight font-medium transition-opacity hover:opacity-80",
        PRIORITY_COLORS[task.priority],
        done && "bg-muted text-muted-foreground line-through"
      )}
    >
      {task.title}
    </NavLink>
  );
}
