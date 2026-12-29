"use client";

import { NavLink } from "@/components/layout/nav-link";
import { Ellipsis, GripVertical, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Category, TaskStatus, TaskSummary } from "@/types";
import { DueDate } from "./due-date";
import {
  PRIORITY_LABELS,
  PRIORITY_STYLES,
  STATUS_LABELS,
} from "../lib/task-labels";

type KanbanCardProps = {
  task: TaskSummary;
  categories?: Category[];
  onDragStart: (e: React.DragEvent, task: TaskSummary) => void;
  onMove: (task: TaskSummary, status: TaskStatus) => void;
};

export function KanbanCard({
  task,
  categories = [],
  onDragStart,
  onMove,
}: KanbanCardProps) {
  const taskCategories = categories.filter((c) =>
    task.categories.includes(c.id)
  );

  return (
    <div
      draggable={!task.readOnly}
      onDragStart={(e) => onDragStart(e, task)}
      className={cn(
        "group flex flex-col gap-2 rounded-xl border bg-card p-3 shadow-sm transition-colors hover:ring-1 hover:ring-primary/20",
        !task.readOnly && "cursor-grab active:cursor-grabbing"
      )}
    >
      <div className="flex items-start gap-2">
        {!task.readOnly && (
          <GripVertical className="mt-0.5 size-3.5 shrink-0 text-muted-foreground/50" />
        )}
        <NavLink
          href={`/dashboard/tasks/${task.id}`}
          draggable={false}
          onClick={(e) => e.stopPropagation()}
          className="line-clamp-2 flex-1 text-sm font-medium leading-snug wrap-anywhere hover:text-primary"
        >
          {task.title}
        </NavLink>
        {/* Arrastrar no funciona en pantallas táctiles ni con teclado. */}
        {!task.readOnly && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon"
                  className="-mt-1 -mr-1 size-7"
                  aria-label={`Mover ${task.title}`}
                >
                  <Ellipsis className="size-4" />
                </Button>
              }
            />
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel>Mover a</DropdownMenuLabel>
                {(Object.keys(STATUS_LABELS) as TaskStatus[])
                  .filter((status) => status !== task.status)
                  .map((status) => (
                    <DropdownMenuItem
                      key={status}
                      onClick={() => onMove(task, status)}
                    >
                      {STATUS_LABELS[status]}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5 pl-5.5">
        <Badge
          variant="outline"
          className={cn("h-5 px-2 text-[10px]", PRIORITY_STYLES[task.priority])}
        >
          {PRIORITY_LABELS[task.priority]}
        </Badge>
        {taskCategories.slice(0, 3).map((category) => (
          <span
            key={category.id}
            title={category.name}
            className="size-2 rounded-full"
            style={{ backgroundColor: category.color }}
          />
        ))}
        {taskCategories.length > 3 && (
          <span className="text-[10px] text-muted-foreground">
            +{taskCategories.length - 3}
          </span>
        )}
      </div>

      {task.assigneeName && (
        <span className="flex items-center gap-1 pl-5.5 text-[11px] text-muted-foreground">
          <UserRound className="size-3" />
          {task.assigneeName}
        </span>
      )}

      {task.dueDate && (
        <DueDate
          value={task.dueDate}
          status={task.status}
          className="pl-5.5 text-[11px]"
        />
      )}
    </div>
  );
}
