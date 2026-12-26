"use client";

import type { Project, TaskSummary } from "@/types";
import { ShowMoreButton, useVisibleCount } from "./show-more";
import { TaskCard } from "./task-card";

export function TaskCards({
  tasks,
  projects = [],
  readOnly = false,
  className,
}: {
  tasks: TaskSummary[];
  /** Para mostrar el proyecto de cada tarea; se omite dentro de un proyecto. */
  projects?: Project[];
  readOnly?: boolean;
  className: string;
}) {
  const [limit, showMore] = useVisibleCount(30);

  return (
    <>
      <div className={className}>
        {tasks.slice(0, limit).map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            readOnly={readOnly}
            project={projects.find((p) => p.id === task.projectId)}
          />
        ))}
      </div>
      <ShowMoreButton
        shown={Math.min(limit, tasks.length)}
        total={tasks.length}
        onClick={showMore}
      />
    </>
  );
}
