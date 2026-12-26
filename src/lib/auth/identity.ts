import { AsyncLocalStorage } from "node:async_hooks";

import type { AuthUser } from "@/lib/auth/session";

// Identidad para peticiones sin cookie (MCP). Solo la fija el endpoint que ya
// validó la clave, así una clave nunca abre páginas ni server actions.
const identity = new AsyncLocalStorage<AuthUser>();

export function runAs<T>(user: AuthUser, fn: () => T): T {
  return identity.run(user, fn);
}

export function currentIdentity(): AuthUser | undefined {
  return identity.getStore();
}
