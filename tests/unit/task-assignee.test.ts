import { describe, expect, it, vi } from "vitest";

const values = vi.fn();

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => [] }) }) }),
    }),
    insert: () => ({
      values: (row: Record<string, unknown>) => {
        values(row);
        const now = new Date();
        return { returning: async () => [{ ...row, id: "t-1", createdAt: now, updatedAt: now }] };
      },
    }),
  },
}));
vi.mock("@/lib/auth/session", () => ({
  requireSession: async () => ({ uid: "yo", email: "yo@utp.ac.pa", displayName: "Yo" }),
}));
vi.mock("@/features/tasks/queries", () => ({
  getAssignableUsers: async () => [{ id: "miembro", displayName: "Miembro del espacio" }],
}));
vi.mock("@/features/notifications/service", () => ({ createNotification: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { createTask } = await import("@/features/tasks/actions");

const input = (assigneeId: string) => ({
  title: "Tarea",
  priority: "medium" as const,
  recurrence: "none" as const,
  assigneeId,
});

describe("asignación de tareas", () => {
  it("acepta a quien ofrece getAssignableUsers", async () => {
    const result = await createTask(input("miembro"));
    expect(result.success).toBe(true);
    expect(values).toHaveBeenCalledWith(
      expect.objectContaining({ assigneeName: "Miembro del espacio" })
    );
  });

  it("rechaza a un usuario ajeno", async () => {
    values.mockClear();
    const result = await createTask(input("ajeno"));
    expect(result).toEqual({ success: false, error: "No puedes asignar la tarea a ese usuario" });
    expect(values).not.toHaveBeenCalled();
  });
});
