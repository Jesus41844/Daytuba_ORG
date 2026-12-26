import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Column, getTableColumns, getTableName, type Table } from "drizzle-orm";

import { ForbiddenError, NotFoundError } from "@/lib/errors";
import { requireSession } from "@/lib/auth/session";

const state = vi.hoisted(() => ({
  rows: new Map<string, Record<string, unknown>[]>(),
  session: { uid: "owner-1", email: "a@b.co", displayName: "A", photoUrl: null },
}));

vi.mock("@/lib/auth/session", () => ({
  requireSession: vi.fn(),
}));

// Base falsa: sin where; los leftJoin unen por projectId cuando la fila lo trae.
vi.mock("@/db", () => ({
  db: {
    select(fields: Record<string, Column>) {
      const query = (base: Table, joined: Table[]) => {
        const rows = () =>
          (state.rows.get(getTableName(base)) ?? []).map((row) => {
            const sources = new Map([[getTableName(base), row]]);
            for (const table of joined) {
              const match = (state.rows.get(getTableName(table)) ?? []).find(
                (r) => !r.projectId || r.projectId === row.id
              );
              if (match) sources.set(getTableName(table), match);
            }
            return Object.fromEntries(
              Object.entries(fields).map(([key, column]) => {
                const property = Object.entries(
                  getTableColumns(column.table)
                ).find(([, c]) => c.name === column.name)![0];
                const source = sources.get(getTableName(column.table));
                return [key, source?.[property] ?? null];
              })
            );
          });
        const builder = {
          leftJoin: (table: Table) => query(base, [...joined, table]),
          where: () => builder,
          limit: () => builder,
          then: (resolve: (rows: unknown[]) => unknown) =>
            Promise.resolve(rows()).then(resolve),
        };
        return builder;
      };
      return { from: (table: Table) => query(table, []) };
    },
  },
}));

const {
  getAccessibleProjects,
  getProjectAccess,
  requireProjectAccess,
  requireProjectManager,
  requireTaskAccess,
} = await import("@/lib/access");

beforeEach(() => {
  state.rows.clear();
  state.session.uid = "owner-1";
  vi.mocked(requireSession).mockImplementation(async () => state.session);
});

describe("getProjectAccess", () => {
  it("owner: read-write sin ser miembro", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    const access = await getProjectAccess("p1", state.session);
    expect(access).toEqual({ role: "owner", readWrite: true });
  });

  it("member: read-write por membresía", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "member-1", role: "member" },
    ]);
    const access = await getProjectAccess("p1", {
      uid: "member-1",
      email: "e@b.co",
      displayName: "E",
      photoUrl: null,
    });
    expect(access).toEqual({ role: "member", readWrite: true });
  });

  it("viewer: solo lectura", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "viewer-1", role: "viewer" },
    ]);
    const access = await getProjectAccess("p1", {
      uid: "viewer-1",
      email: "v@b.co",
      displayName: "V",
      photoUrl: null,
    });
    expect(access).toEqual({ role: "viewer", readWrite: false });
  });

  it("no miembro: null", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    const access = await getProjectAccess("p1", {
      uid: "x-1",
      email: "x@b.co",
      displayName: "X",
      photoUrl: null,
    });
    expect(access).toBeNull();
  });

  it("proyecto inexistente: null", async () => {
    expect(await getProjectAccess("no-existe", state.session)).toBeNull();
  });
});

describe("getAccessibleProjects", () => {
  it("une proyectos propios y compartidos, sin los ajenos", async () => {
    state.rows.set("projects", [
      { id: "own-1", userId: "owner-1" },
      { id: "own-2", userId: "owner-1" },
      { id: "shared-1", userId: "other-1" },
      { id: "ajeno-1", userId: "other-1" },
    ]);
    state.rows.set("project_members", [
      { projectId: "shared-1", userId: "owner-1", role: "member" },
      { projectId: "own-2", userId: "owner-1", role: "viewer" },
    ]);
    const accessible = await getAccessibleProjects(state.session.uid);
    expect(accessible.map(({ id }) => id).sort()).toEqual(["own-1", "own-2", "shared-1"]);
  });
});

describe("requireProjectAccess", () => {
  it("lanza NotFound si no tiene acceso", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.session.uid = "stranger-1";
    await expect(requireProjectAccess("p1")).rejects.toThrow(NotFoundError);
  });

  it("lanza Forbidden al pedir write como viewer", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "viewer-1", role: "viewer" },
    ]);
    state.session.uid = "viewer-1";
    await expect(requireProjectAccess("p1", { write: true })).rejects.toThrow(
      ForbiddenError
    );
  });

  it("member: write permitido", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "member-1", role: "member" },
    ]);
    state.session.uid = "member-1";
    await expect(requireProjectAccess("p1", { write: true })).resolves.toEqual({
      role: "member",
      readWrite: true,
    });
  });
});

describe("requireProjectManager", () => {
  it("owner: gestiona directamente", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    await expect(requireProjectManager("p1")).resolves.toMatchObject({
      isOwner: true,
    });
  });

  it("co_owner: gestiona como no propietario", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [{ role: "co_owner" }]);
    state.session.uid = "co-1";
    await expect(requireProjectManager("p1")).resolves.toMatchObject({
      isOwner: false,
    });
  });

  it.each(["member", "viewer"])("%s: lanza Forbidden", async (role) => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [{ role }]);
    state.session.uid = "x-1";
    await expect(requireProjectManager("p1")).rejects.toThrow(ForbiddenError);
  });
});

describe("rol heredado del espacio", () => {
  const user = { uid: "u-1", email: "u@b.co", displayName: "U", photoUrl: null };

  it.each([
    ["admin", undefined, "co_owner"],
    ["member", undefined, "member"],
    ["viewer", undefined, "viewer"],
    ["admin", "viewer", "co_owner"],
    ["viewer", "member", "member"],
  ])("espacio %s + proyecto %s -> %s", async (ws, member, expected) => {
    state.rows.set("projects", [
      { id: "p1", userId: "owner-1", workspaceId: "w1" },
    ]);
    state.rows.set("workspace_members", [{ role: ws }]);
    state.rows.set("project_members", member ? [{ role: member }] : []);
    expect((await getProjectAccess("p1", user))?.role).toBe(expected);
  });
});

describe("requireTaskAccess", () => {
  it("tarea propia: owner read-write aunque esté en proyecto ajeno", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.session.uid = "member-1";
    const access = await requireTaskAccess({ userId: "member-1", projectId: "p1" });
    expect(access).toEqual({ role: "owner", readWrite: true });
  });

  it("tarea en proyecto compartido como viewer: solo lectura", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "viewer-1", role: "viewer" },
    ]);
    state.session.uid = "viewer-1";
    const access = await requireTaskAccess({
      userId: "owner-1",
      projectId: "p1",
    });
    expect(access).toEqual({ role: "viewer", readWrite: false });
  });

  it("tarea propia en proyecto donde solo lee: sin escritura", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [{ role: "viewer" }]);
    state.session.uid = "viewer-1";
    await expect(
      requireTaskAccess({ userId: "viewer-1", projectId: "p1" }, { write: true })
    ).rejects.toThrow(ForbiddenError);
  });

  it("tarea ajena sin proyecto: NotFound", async () => {
    await expect(
      requireTaskAccess({ userId: "other-1", projectId: null })
    ).rejects.toThrow(NotFoundError);
  });

  it("write como viewer: Forbidden", async () => {
    state.rows.set("projects", [{ id: "p1", userId: "owner-1" }]);
    state.rows.set("project_members", [
      { projectId: "p1", userId: "viewer-1", role: "viewer" },
    ]);
    state.session.uid = "viewer-1";
    await expect(
      requireTaskAccess({ userId: "owner-1", projectId: "p1" }, { write: true })
    ).rejects.toThrow(ForbiddenError);
  });
});