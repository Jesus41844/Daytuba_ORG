import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Column, Param, StringChunk, getTableColumns, getTableName, type Table } from "drizzle-orm";

const state = vi.hoisted(() => ({
  rows: {} as Record<string, Record<string, unknown>[]>,
  writes: [] as string[],
  uid: "owner",
}));

// Base falsa: solo entiende condiciones eq()/ne() unidas con and().
vi.mock("@/db", () => {
  const match = (table: Table, where: unknown) => {
    const pairs: [Column, unknown, boolean][] = [];
    let negated = false;
    let column: Column | undefined;
    const walk = (chunk: unknown) => {
      if (chunk instanceof Column) column = chunk;
      else if (chunk instanceof StringChunk) negated = chunk.value.join("").includes("<>");
      else if (chunk instanceof Param && column) pairs.push([column, chunk.value, negated]);
      else (chunk as { queryChunks?: unknown[] })?.queryChunks?.forEach(walk);
    };
    walk(where);
    const keys = Object.entries(getTableColumns(table));
    return (state.rows[getTableName(table)] ?? []).filter((row) =>
      pairs.every(([col, value, not]) => {
        const key = keys.find(([, c]) => c.name === col.name)![0];
        return !(key in row) || (row[key] === value) !== not;
      })
    );
  };
  // Une cada leftJoin y deja las columnas pedidas; sin campos, la fila tal cual.
  type Row = Record<string, unknown>;
  const project = (base: Table, rows: Row[], joins: [Table, unknown][], fields?: Record<string, Column>) =>
    !fields || joins.length === 0
      ? rows
      : rows.map((row) => {
          const found = new Map([[getTableName(base), row]]);
          for (const [table, on] of joins) {
            const hit = match(table, on)[0];
            if (hit) found.set(getTableName(table), hit);
          }
          return Object.fromEntries(
            Object.entries(fields).map(([key, column]) => {
              const property = Object.entries(getTableColumns(column.table)).find(
                ([, c]) => c.name === column.name
              )![0];
              return [key, found.get(getTableName(column.table))?.[property] ?? null];
            })
          );
        });
  const query = (result: (where: unknown, joins: [Table, unknown][]) => unknown[]) => {
    let where: unknown;
    const joins: [Table, unknown][] = [];
    const builder = {
      leftJoin: (table: Table, on: unknown) => (joins.push([table, on]), builder),
      where: (w: unknown) => ((where = w), builder),
      limit: () => builder,
      for: () => builder,
      returning: () => builder,
      then: (resolve: (rows: unknown[]) => unknown) =>
        Promise.resolve(result(where, joins)).then(resolve),
    };
    return builder;
  };
  const write = (kind: string, table: Table) => {
    state.writes.push(`${kind} ${getTableName(table)}`);
  };
  const db = {
    select: (fields?: Record<string, Column>) => ({
      from: (t: Table) => query((w, joins) => project(t, match(t, w), joins, fields)),
    }),
    insert: (t: Table) => ({
      values: () => (write("insert", t), query(() => [])),
    }),
    update: (t: Table) => ({ set: () => (write("update", t), query(() => [])) }),
    delete: (t: Table) => (write("delete", t), query((w) => match(t, w))),
    transaction: (fn: (tx: unknown) => unknown) => fn(db),
  };
  return { db };
});
vi.mock("@/lib/auth/session", () => ({
  requireSession: async () => ({ uid: state.uid, email: "a@b.co", displayName: "A" }),
}));
vi.mock("@/features/notifications/service", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/push", () => ({ sendPushNotification: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/rate-limit", () => ({ hitRateLimit: vi.fn(async () => false) }));

const { inviteMember, removeMember, leaveProject, resolveApproval } = await import(
  "@/features/collaboration/actions"
);

const invite = () =>
  inviteMember({ projectId: "p1", email: "nueva@utp.ac.pa", role: "member" });

beforeEach(() => {
  state.writes.length = 0;
  state.rows = {
    projects: [{ id: "p1", userId: "owner", name: "P", workspaceId: null }],
    users: [{ id: "nueva", email: "nueva@utp.ac.pa" }],
    project_members: [
      { projectId: "p1", userId: "co", role: "co_owner" },
      { projectId: "p1", userId: "mie", role: "member" },
      { projectId: "p1", userId: "lec", role: "viewer" },
    ],
  };
});

describe("gestión de miembros", () => {
  it.each(["mie", "lec"])("%s no puede gestionar", async (uid) => {
    state.uid = uid;
    expect((await invite()).success).toBe(false);
    expect((await removeMember("p1", "co")).success).toBe(false);
    expect(state.writes).toEqual([]);
  });

  it("el co_owner solo deja una solicitud", async () => {
    state.uid = "co";
    expect(await removeMember("p1", "mie")).toEqual({
      success: true,
      data: { status: "pending" },
    });
    expect(state.writes).toEqual(["insert project_approvals"]);
  });

  it("el owner invita sin crear miembro", async () => {
    state.uid = "owner";
    expect(await invite()).toEqual({ success: true, data: { status: "done" } });
    expect(state.writes).toEqual(["insert project_invitations"]);
  });

  it("el owner quita al momento y reasigna sus tareas", async () => {
    state.uid = "owner";
    expect((await removeMember("p1", "mie")).success).toBe(true);
    expect(state.writes).toEqual([
      "delete project_members",
      "update tasks",
      "update tasks",
      "update tasks",
      "delete project_approvals",
    ]);
  });

  it("el owner no se va sin sucesor", async () => {
    state.uid = "owner";
    const result = await leaveProject("p1");
    expect(result).toMatchObject({ success: false });
    expect(state.writes).toEqual([]);
  });

  it("el owner no puede dejar el proyecto a un lector", async () => {
    state.uid = "owner";
    expect((await leaveProject("p1", "lec")).success).toBe(false);
    expect(state.writes).not.toContain("update projects");
  });

  it.each([
    ["project_update", "update projects"],
    ["project_delete", "delete projects"],
  ])("el owner aprueba %s, que no tiene miembro objetivo", async (action, write) => {
    state.uid = "owner";
    // Solo existe el co_owner que la pidió, como fila sin objetivo en la base.
    state.rows.project_members = [{ projectId: "p1", userId: "co", role: "co_owner" }];
    state.rows.project_approvals = [
      { id: "a1", projectId: "p1", requestedBy: "co", action, targetUserId: null, role: null, name: "N", color: null },
    ];
    expect(await resolveApproval("a1", true)).toMatchObject({ success: true });
    expect(state.writes).toContain(write);
  });
});

describe("correo de invitación", () => {
  const sent = vi.fn(async () => new Response("{}"));

  beforeEach(() => {
    sent.mockClear();
    state.uid = "owner";
    state.rows.projects![0]!.name = '<img src=x> "P"';
    vi.stubEnv("RESEND_API_KEY", "clave-de-prueba");
    vi.stubEnv("REMINDER_FROM_EMAIL", "avisos@example.test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://app.example.test/");
    vi.stubGlobal("fetch", sent);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  const body = () => JSON.parse((sent.mock.calls[0] as unknown as [string, { body: string }])[1].body);

  it("llega a la persona invitada, con los nombres escapados", async () => {
    expect((await invite()).success).toBe(true);
    expect(body().to).toEqual(["nueva@utp.ac.pa"]);
    expect(body().html).toContain("&lt;img src=x&gt; &quot;P&quot;");
    expect(body().html).not.toContain("<img");
    expect(body().html).toContain('href="http://app.example.test/dashboard/requests"');
  });

  it("también sale cuando el owner aprueba la del co_owner", async () => {
    state.rows.project_members = [{ projectId: "p1", userId: "co", role: "co_owner" }];
    state.rows.project_approvals = [
      { id: "a1", projectId: "p1", requestedBy: "co", action: "invite", targetUserId: "nueva", role: "member" },
    ];
    expect((await resolveApproval("a1", true)).success).toBe(true);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it("si el envío falla, la invitación queda hecha", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    sent.mockRejectedValueOnce(new Error("sin red"));
    expect(await invite()).toEqual({ success: true, data: { status: "done" } });
    expect(state.writes).toEqual(["insert project_invitations"]);
  });

  it("sin correo configurado no intenta enviar", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    expect((await invite()).success).toBe(true);
    expect(sent).not.toHaveBeenCalled();
  });
});
