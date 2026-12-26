"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Plus, SquareCheckBig } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Project, TaskSummary, Category } from "@/types";
import type { AssignableUser } from "../queries";
import { KanbanBoard } from "./kanban-board";
import { TaskCards } from "./task-cards";

const loadCreateForm = () => import("./create-task-form");
const preloadCreateForm = () => void loadCreateForm();
const CreateTaskForm = dynamic(
  () => loadCreateForm().then((m) => m.CreateTaskForm),
  {
    loading: () => (
      <p role="status" className="text-sm text-muted-foreground">
        Cargando formulario…
      </p>
    ),
  }
);

type TaskListProps = {
  tasks: TaskSummary[];
  projects?: Project[];
  categories?: Category[];
  assignees?: AssignableUser[];
  autoOpen?: boolean;
  projectId?: string;
  canCreate?: boolean;
  kanban?: boolean;
  filtered?: boolean;
};

export function TaskList({
  tasks,
  projects = [],
  categories = [],
  assignees = [],
  autoOpen = false,
  projectId,
  canCreate = true,
  kanban = false,
  filtered = false,
}: TaskListProps) {
  const [showForm, setShowForm] = useState(autoOpen);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Tareas</h2>
        {canCreate && !showForm && (
          <Button
            size="sm"
            onClick={() => setShowForm(true)}
            onMouseEnter={preloadCreateForm}
            onFocus={preloadCreateForm}
          >
            <Plus data-icon="inline-start" />
            Crear tarea
          </Button>
        )}
      </div>

      {canCreate && showForm && (
        <CreateTaskForm
          projects={projects}
          categories={categories}
          assignees={assignees}
          defaultProjectId={projectId}
          onCreated={() => setShowForm(false)}
          onCancel={() => setShowForm(false)}
        />
      )}

      {kanban ? (
        <KanbanBoard tasks={tasks} categories={categories} />
      ) : tasks.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-2 py-10 text-center">
            <SquareCheckBig className="size-8 text-muted-foreground" />
            <p className="text-sm font-medium">No hay tareas</p>
            <p className="text-xs text-muted-foreground">
              {filtered
                ? "Ninguna coincide con los filtros elegidos."
                : canCreate
                  ? "Crea tu primera tarea para empezar a organizar el trabajo."
                  : "Este proyecto todavía no tiene tareas."}
            </p>
          </CardContent>
        </Card>
      ) : (
        <TaskCards
          tasks={tasks}
          projects={projectId ? [] : projects}
          readOnly={!canCreate}
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
        />
      )}
    </div>
  );
}
