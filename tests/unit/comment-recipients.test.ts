import { describe, expect, it, vi } from "vitest";

const createNotification = vi.fn();

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => [{ userId: "dueño", projectId: "p", title: "T", displayName: "Yo" }],
        }),
      }),
    }),
    insert: () => ({
      values: () => ({
        returning: async () => [{ id: "c", createdAt: new Date(), updatedAt: new Date() }],
      }),
    }),
  },
}));
vi.mock("@/lib/auth/session", () => ({ requireSession: async () => ({ uid: "yo" }) }));
vi.mock("@/lib/access", () => ({ requireTaskAccess: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushNotification: vi.fn() }));
vi.mock("@/features/tasks/queries", () => ({
  getAssignableUsers: async () => [{ id: "yo" }, { id: "dueño" }, { id: "del-espacio" }],
}));
vi.mock("@/features/notifications/service", () => ({ createNotification }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { createComment } = await import("@/features/comments/actions");

describe("avisos de comentarios", () => {
  it("incluye a los miembros del espacio y excluye al autor", async () => {
    await createComment({ taskId: "t", body: "Hola" });
    expect(createNotification.mock.calls.map(([n]) => n.userId)).toEqual([
      "dueño",
      "del-espacio",
    ]);
  });
});
