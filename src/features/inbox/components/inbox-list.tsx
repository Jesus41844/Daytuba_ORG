"use client";

import { NavLink } from "@/components/layout/nav-link";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { TaskSummary } from "@/types";
import { DueDate } from "@/features/tasks/components/due-date";
import { ShowMoreButton, useVisibleCount } from "@/features/tasks/components/show-more";
import { PRIORITY_LABELS, PRIORITY_STYLES } from "@/features/tasks/lib/task-labels";

type InboxListProps = {
  tasks: TaskSummary[];
};

export function InboxList({ tasks }: InboxListProps) {
  const [limit, showMore] = useVisibleCount(30);

  if (tasks.length === 0) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center">
          <Inbox className="size-8 text-muted-foreground" />
          <p className="text-sm font-medium">Bandeja vacía</p>
          <p className="text-xs text-muted-foreground">
            No tienes tareas pendientes.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardContent className="flex flex-col p-0">
          {tasks.slice(0, limit).map((task, index) => {
            return (
              <NavLink
                key={task.id}
                href={`/dashboard/tasks/${task.id}`}
                className={cn(
                  "flex items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/50",
                  index > 0 && "border-t border-border/30"
                )}
              >
                <Badge
                  variant="outline"
                  className={PRIORITY_STYLES[task.priority]}
                >
                  {PRIORITY_LABELS[task.priority]}
                </Badge>

                <span className="min-w-0 flex-1 truncate text-sm font-medium">
                  {task.title}
                </span>

                {task.dueDate && (
                  <DueDate value={task.dueDate} status={task.status} />
                )}
              </NavLink>
            );
          })}
        </CardContent>
      </Card>
      <ShowMoreButton
        shown={Math.min(limit, tasks.length)}
        total={tasks.length}
        onClick={showMore}
      />
    </>
  );
}
