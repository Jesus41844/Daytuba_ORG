import { describe, expect, it, vi } from "vitest";

let admins: { userId: string }[] = [];
const update = vi.fn(() => ({ set: () => ({ where: async () => {} }) }));
const tx = {
  select: () => ({
    from: () => ({ where: () => ({ orderBy: () => ({ for: async () => admins }) }) }),
  }),
  update,
};

vi.mock("@/db", () => ({
  db: { transaction: (run: (t: typeof tx) => unknown) => run(tx) },
}));
vi.mock("@/lib/access", () => ({ requireWorkspaceAdmin: vi.fn(), getWorkspaceRole: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/active-workspace", () => ({ setActiveWorkspaceCookie: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushNotification: vi.fn() }));
vi.mock("@/features/notifications/service", () => ({ createNotification: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { updateWorkspaceMemberRole } = await import("@/features/workspaces/actions");

const demote = () =>
  updateWorkspaceMemberRole({ workspaceId: "ws", memberUserId: "a", role: "member" });

describe("último administrador", () => {
  it("no puede quitarse el rol", async () => {
    admins = [{ userId: "a" }];
    const result = await demote();
    expect(result.success).toBe(false);
    expect(update).not.toHaveBeenCalled();
  });

  it("puede si queda otro administrador", async () => {
    admins = [{ userId: "a" }, { userId: "b" }];
    expect((await demote()).success).toBe(true);
    expect(update).toHaveBeenCalled();
  });
});
