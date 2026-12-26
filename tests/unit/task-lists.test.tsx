import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

import { KanbanBoard } from "@/features/tasks/components/kanban-board";
import { TaskList } from "@/features/tasks/components/task-list";
import type { TaskSummary } from "@/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/features/tasks/actions", () => ({}));

const tasks = (n: number): TaskSummary[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    projectId: null,
    title: `Tarea ${i}`,
    status: "pending",
    priority: "medium",
    assigneeName: "",
    dueDate: null,
    reminderAt: null,
    isArchived: false,
    categories: [],
    source: "manual",
    updatedAt: "2026-01-01T00:00:00.000Z",
  }));
const titles = () => screen.queryAllByText(/^Tarea \d+$/).length;
const more = (rest: number) =>
  screen.getByText(`Mostrar más (${rest} restantes)`);

describe("listas de tareas", () => {
  afterEach(cleanup);

  it("la lista pinta 30 y el botón suma 30", { timeout: 15_000 }, () => {
    render(<TaskList tasks={tasks(65)} />);
    expect(titles()).toBe(30);
    fireEvent.click(more(35));
    expect(titles()).toBe(60);
    fireEvent.click(more(5));
    expect(titles()).toBe(65);
    expect(screen.queryByText(/Mostrar más/)).not.toBeInTheDocument();
  });

  it("el tablero topa en 20 por columna y el contador muestra el total", () => {
    render(<KanbanBoard tasks={tasks(25)} />);
    expect(titles()).toBe(20);
    expect(screen.getByText("25")).toBeInTheDocument();
    fireEvent.click(more(5));
    expect(titles()).toBe(25);
  });

  it("la prioridad sale en español", () => {
    render(<TaskList tasks={tasks(1)} />);
    expect(screen.getByText("Media")).toBeInTheDocument();
    expect(screen.queryByText("medium")).not.toBeInTheDocument();
  });
});
