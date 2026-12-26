import { describe, expect, it } from "vitest";

import { NextRequest } from "next/server";

import { safeRedirect } from "@/lib/auth/safe-redirect";
import { config, proxy } from "@/proxy";

// El matcher decide si el proxy llega a correr. Las rutas de cron se
// autentican con el header Authorization, así que si el proxy las intercepta
// las manda a /login con un 307 y el barrido nunca se ejecuta.
const matcher = new RegExp(`^${config.matcher[0]}$`);

describe("matcher del proxy", () => {
  it("deja pasar las rutas de cron sin interceptarlas", () => {
    expect(matcher.test("/api/cron/reminders")).toBe(false);
    expect(matcher.test("/api/cron/moodle-sync")).toBe(false);
  });

  it("sigue sin interceptar auth ni estáticos", () => {
    expect(matcher.test("/api/auth/clear-session")).toBe(false);
    expect(matcher.test("/_next/static/chunk.js")).toBe(false);
    expect(matcher.test("/icons/icon-192.png")).toBe(false);
  });

  it("sigue protegiendo las páginas y el resto de la API", () => {
    expect(matcher.test("/dashboard")).toBe(true);
    expect(matcher.test("/dashboard/tasks")).toBe(true);
    expect(matcher.test("/api/push/subscribe")).toBe(true);
    expect(matcher.test("/api/blob-upload")).toBe(true);
  });
});

describe("proxy con sesión abierta", () => {
  const visit = (path: string) =>
    proxy(
      new NextRequest(`http://localhost${path}`, {
        headers: { cookie: "__session=x" },
      })
    ).headers.get("location");

  it("saca de /login pero deja abrir el enlace de recuperación", () => {
    expect(visit("/login")).toBe("http://localhost/dashboard");
    expect(visit("/reset-password?token=abc")).toBeNull();
  });
});

describe("duración de la cookie", () => {
  const cookie = (headers?: Record<string, string>) =>
    proxy(
      new NextRequest("http://localhost/dashboard", {
        headers: { cookie: "__session=x", ...headers },
      })
    ).cookies.get("__session");

  it("cada visita la alarga 7 días, pero no una action (cerrar sesión la borra)", () => {
    expect(cookie()).toMatchObject({ value: "x", maxAge: 604800, httpOnly: true });
    expect(cookie({ "next-action": "abc" })).toBeUndefined();
  });
});

describe("proxy sin sesión", () => {
  const visit = (path: string, headers?: Record<string, string>) =>
    proxy(new NextRequest(`http://localhost${path}`, { headers })).headers.get(
      "location"
    );

  it("recuerda la página pedida, con sus parámetros", () => {
    const location = new URL(visit("/dashboard/tasks?view=kanban")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("redirect")).toBe(
      "/dashboard/tasks?view=kanban"
    );
  });

  it("no redirige las server actions", () => {
    expect(visit("/dashboard/tasks", { "next-action": "abc" })).toBeNull();
  });
});

describe("safeRedirect", () => {
  it("solo acepta páginas de la app", () => {
    expect(safeRedirect("/dashboard/tasks/1?a=b")).toBe(
      "/dashboard/tasks/1?a=b"
    );
    for (const bad of [
      null,
      "",
      "https://malo.test",
      "//malo.test/dashboard",
      "/\\malo.test",
      "/dashboard.malo.test",
    ]) {
      expect(safeRedirect(bad)).toBe("/dashboard");
    }
  });
});
