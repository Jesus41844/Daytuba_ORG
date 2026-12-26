// @vitest-environment node
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  total: 0,
  values: vi.fn(),
  where: vi.fn(),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({ from: () => ({ where: async () => [{ total: m.total }] }) }),
    insert: () => ({ values: m.values }),
    delete: () => ({ where: m.where }),
  },
}));
vi.mock("@/lib/auth/session", async (original) => ({
  ...(await original<typeof import("@/lib/auth/session")>()),
  requireSession: async () => ({ uid: "yo" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const { createApiKey, revokeApiKey } = await import("@/features/api-keys/actions");
const { hashToken } = await import("@/lib/auth/session");
const { runAs } = await import("@/lib/auth/identity");

beforeEach(() => {
  vi.clearAllMocks();
  m.total = 0;
});

describe("claves de API", () => {
  it("devuelve la clave una vez y guarda solo su hash y prefijo", async () => {
    const result = await createApiKey({ name: " Portátil ", canWrite: false });
    if (!result.success) throw new Error(result.error);
    const { key } = result.data;
    expect(key).toMatch(/^dtb_[\w-]{43}$/);
    expect(m.values).toHaveBeenCalledWith({
      id: hashToken(key),
      userId: "yo",
      name: "Portátil",
      prefix: key.slice(0, 12),
      canWrite: false,
    });
    expect(JSON.stringify(m.values.mock.calls)).not.toContain(key);
  });

  it("rechaza nombres vacíos o largos", async () => {
    for (const name of ["  ", "x".repeat(61)]) {
      expect((await createApiKey({ name, canWrite: true })).success).toBe(false);
    }
    expect(m.values).not.toHaveBeenCalled();
  });

  it("no pasa de 10 claves", async () => {
    m.total = 10;
    const result = await createApiKey({ name: "Otra", canWrite: false });
    expect(result).toMatchObject({ success: false, error: expect.stringContaining("10") });
    expect(m.values).not.toHaveBeenCalled();
  });

  it("revocar filtra por id y por usuario", async () => {
    await revokeApiKey("k1");
    const query = new PgDialect().sqlToQuery(m.where.mock.calls[0]![0] as SQL);
    expect(query.sql).toContain('"api_keys"."user_id"');
    expect(query.params).toEqual(["k1", "yo"]);
  });

  it("con identidad de clave no se gestionan claves", async () => {
    const user = { uid: "yo", email: "", displayName: "", photoUrl: null };
    const created = await runAs(user, () => createApiKey({ name: "x", canWrite: true }));
    const revoked = await runAs(user, () => revokeApiKey("k1"));
    expect(created.success || revoked.success).toBe(false);
    expect(m.values).not.toHaveBeenCalled();
    expect(m.where).not.toHaveBeenCalled();
  });
});
