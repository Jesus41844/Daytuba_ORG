// @vitest-environment node
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  delete: vi.fn(),
  update: vi.fn(),
  transaction: vi.fn(),
  sendEmail: vi.fn(async () => true),
  after: vi.fn(),
  cookie: vi.fn(),
}));

vi.mock("@/db", () => ({ db: m }));
vi.mock("next/server", () => ({ after: m.after }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }),
  cookies: async () => ({ get: m.cookie, set: vi.fn() }),
}));
vi.mock("@/lib/email", () => ({
  isEmailConfigured: () => true,
  sendEmail: m.sendEmail,
}));

import { login, requestPasswordReset, resetPassword } from "@/features/auth/actions";
import { getSession } from "@/lib/auth/session";

/** Cadena de consulta de drizzle que resuelve a `result`. */
function query(result: unknown) {
  const q: Record<string, unknown> = {
    then: (ok: (v: unknown) => void, ko: (e: unknown) => void) =>
      (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)).then(ok, ko),
  };
  for (const name of ["from", "innerJoin", "where", "limit", "values", "set", "onConflictDoUpdate", "returning"]) {
    q[name] = () => q;
  }
  return q;
}

beforeEach(() => {
  vi.clearAllMocks();
  m.insert.mockImplementation(() => query([{ count: 1 }]));
});

describe("requestPasswordReset", () => {
  it("responde igual exista o no la cuenta, y solo escribe a quien existe", async () => {
    const jobs: (() => Promise<void>)[] = [];
    m.after.mockImplementation((job) => jobs.push(job));

    const known = await requestPasswordReset("Ana@utp.ac.pa");
    const unknown = await requestPasswordReset("nadie@utp.ac.pa");
    expect(known).toEqual(unknown);
    expect(m.select).not.toHaveBeenCalled();

    m.select.mockReturnValueOnce(query([{ id: "u1" }])).mockReturnValueOnce(query([]));
    for (const job of jobs) await job();
    expect(m.sendEmail).toHaveBeenCalledOnce();
    expect(m.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ to: "ana@utp.ac.pa" })
    );
  });

  it("bloquea al superar el límite", async () => {
    m.insert.mockImplementation(() => query([{ count: 31 }]));
    const result = await requestPasswordReset("ana@utp.ac.pa");
    expect(result.success).toBe(false);
    expect(m.after).not.toHaveBeenCalled();
  });
});

describe("login", () => {
  it("bloqueado no llega a consultar el usuario", async () => {
    m.insert.mockImplementation(() => query([{ count: 11 }]));
    const result = await login("ana@utp.ac.pa", "secreta1");
    expect(result).toMatchObject({ success: false, error: expect.stringContaining("Demasiados") });
    expect(m.insert).toHaveBeenCalledOnce();
    expect(m.select).not.toHaveBeenCalled();
  });
});

describe("resetPassword", () => {
  it("con token usado o caducado no cambia nada", async () => {
    const where = vi.fn();
    const tx = {
      delete: vi.fn(() => ({ where: (c: unknown) => (where(c), query([])) })),
      update: vi.fn(),
    };
    m.transaction.mockImplementation((run) => run(tx));

    const result = await resetPassword("token-viejo", "secreta1");

    expect(result).toMatchObject({ success: false, code: "INVALID_TOKEN" });
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.delete).toHaveBeenCalledOnce();
    expect(new PgDialect().sqlToQuery(where.mock.calls[0]![0]).sql).toContain('"expires_at" > ');
  });
});

describe("getSession", () => {
  it("propaga el error de la base en vez de tratarlo como sin sesión", async () => {
    m.cookie.mockReturnValue({ value: "t" });
    m.select.mockReturnValue(query(new Error("db caída")));
    await expect(getSession()).rejects.toThrow("db caída");
  });

  it("usar la app alarga la sesión, como mucho una vez por hora", async () => {
    const HOUR = 60 * 60 * 1000;
    const user = { uid: "u1", email: "a@utp.ac.pa", displayName: "Ana", photoUrl: null };
    const row = (hours: number) =>
      query([{ ...user, expiresAt: new Date(Date.now() + hours * HOUR) }]);
    const set = vi.fn<(values: { expiresAt: Date }) => unknown>(() => query([]));
    m.cookie.mockReturnValue({ value: "t" });
    m.update.mockReturnValue({ set });

    m.select.mockReturnValue(row(7 * 24 - 0.5));
    expect(await getSession()).toEqual(user);
    expect(m.update).not.toHaveBeenCalled();

    m.select.mockReturnValue(row(24));
    expect(await getSession()).toEqual(user);
    const days = (set.mock.calls[0]![0].expiresAt.getTime() - Date.now()) / (24 * HOUR);
    expect(days).toBeCloseTo(7, 2);
  });
});
