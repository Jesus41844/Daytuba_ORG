import { CalendarIcon } from "lucide-react";

import { formatDueDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types";

export function DueDate({
  value,
  status,
  className,
}: {
  value: string;
  status: TaskStatus;
  className?: string;
}) {
  const isOverdue =
    status !== "completed" &&
    status !== "cancelled" &&
    new Date(value) < new Date();

  return (
    <span
      suppressHydrationWarning
      className={cn(
        "flex shrink-0 items-center gap-1 text-xs text-muted-foreground",
        isOverdue && "font-medium text-destructive",
        className
      )}
    >
      <CalendarIcon className="size-3" />
      {formatDueDate(value)}
      {isOverdue && <span className="sr-only">(vencida)</span>}
    </span>
  );
}
