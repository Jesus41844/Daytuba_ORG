// @vitest-environment node
import { PgDialect } from "drizzle-orm/pg-core";
import { beforeEach, describe, expect, it, vi } from "vitest";

const onConflictDoUpdate = vi.fn();
const values = vi.fn(() => ({ onConflictDoUpdate }));
const where = vi.fn();

vi.mock("@/db", () => ({
  db: { insert: () => ({ values }), delete: () => ({ where }) },
}));
vi.mock("@/lib/auth/session", () => ({
  getSession: async () => ({ uid: "user-2" }),
}));

import { POST as subscribe } from "@/app/api/push/subscribe/route";
import { POST as unsubscribe } from "@/app/api/push/unsubscribe/route";

const request = (body: unknown) =>
  new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify(body),
  });
const keys = { p256dh: "clave", auth: "secreto" };

beforeEach(() => vi.clearAllMocks());

describe("push/subscribe", () => {
  it("reasigna la suscripción al usuario actual", async () => {
    const res = await subscribe(
      request({ endpoint: "https://push.example/abc", ...keys })
    );
    expect(res.status).toBe(200);
    expect(onConflictDoUpdate.mock.calls[0]![0].set.userId).toBe("user-2");
  });

  it.each([
    "http://push.example/abc",
    "no-es-url",
    `https://push.example/${"a".repeat(3000)}`,
  ])("rechaza el endpoint %#", async (endpoint) => {
    const res = await subscribe(request({ endpoint, ...keys }));
    expect(res.status).toBe(400);
    expect(values).not.toHaveBeenCalled();
  });
});

describe("push/unsubscribe", () => {
  it("borra solo la suscripción del usuario de la sesión", async () => {
    await unsubscribe(request({ endpoint: "https://push.example/abc" }));
    const query = new PgDialect().sqlToQuery(where.mock.calls[0]![0]);
    expect(query.sql).toContain("user_id");
    expect(query.params).toEqual(["https://push.example/abc", "user-2"]);
  });
});
