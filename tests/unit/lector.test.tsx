import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { KanbanBoard } from "@/features/tasks/components/kanban-board";
import { TaskCard } from "@/features/tasks/components/task-card";
import { getArchivedTasks, getUserTasks } from "@/features/tasks/queries";
import { getUserProjects } from "@/features/projects/queries";
import { applyTaskStatusChange } from "@/lib/offline-queue";
import type { TaskSummary } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/tasks/actions", () => ({}));
vi.mock("@/lib/offline-queue", () => ({
  applyTaskStatusChange: vi.fn(async () => ({ outcome: "queued" })),
}));
vi.mock("@/lib/auth/session", () => ({
  requireSession: async () => ({ uid: "yo" }),
}));
vi.mock("@/lib/access", () => ({
  visibleTask: () => undefined,
  accessibleProject: () => undefined,
  getReadOnlyProjectIds: async () => new Set(["ajeno"]),
}));
vi.mock("@/db", () => {
  const now = new Date();
  const rows = ["ajeno", "mio", null].map((projectId) => ({
    // Sirve de tarea (projectId) y de proyecto (id).
    id: projectId ?? "suelta",
    projectId,
    createdAt: now,
    updatedAt: now,
    categories: [],
  }));
  const query = Object.assign(Promise.resolve(rows), {
    from: () => query,
    where: () => query,
    orderBy: () => query,
  });
  return { db: { select: () => query } };
});

const task = (readOnly: boolean): TaskSummary => ({
  id: "t1",
  projectId: "p1",
  title: "Tarea",
  status: "pending",
  priority: "medium",
  assigneeName: "",
  dueDate: null,
  reminderAt: null,
  isArchived: false,
  categories: [],
  source: "manual",
  updatedAt: "2026-01-01T00:00:00.000Z",
  readOnly,
});

function drop(readOnly: boolean) {
  render(<KanbanBoard tasks={[task(readOnly)]} />);
  fireEvent.drop(screen.getByText("Completada"), {
    dataTransfer: { getData: () => "t1" },
  });
}

describe("solo lectura", () => {
  afterEach(() => {
    cleanup();
    vi.mocked(applyTaskStatusChange).mockClear();
  });

  it("las consultas marcan lo que está en un proyecto de lector", async () => {
    for (const rows of [await getUserTasks(), await getArchivedTasks(), await getUserProjects()]) {
      expect(rows.map((row) => Boolean(row.readOnly))).toEqual([true, false, false]);
    }
  });

  it("la tarjeta no ofrece completar ni opciones, pero sí abrir", () => {
    render(<TaskCard task={task(true)} />);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tarea" })).toBeInTheDocument();
  });

  it("el Kanban no deja arrastrar, soltar ni mover", () => {
    drop(true);
    expect(screen.queryByRole("button", { name: /Mover/ })).not.toBeInTheDocument();
    expect(document.querySelector("[draggable=true]")).toBeNull();
    expect(applyTaskStatusChange).not.toHaveBeenCalled();
  });

  it("quien edita conserva arrastrar y mover", () => {
    drop(false);
    expect(screen.getByRole("button", { name: "Mover Tarea" })).toBeInTheDocument();
    expect(applyTaskStatusChange).toHaveBeenCalledTimes(1);
  });
});
