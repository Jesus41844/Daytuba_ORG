import { cache } from "react";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { and, eq, gt, ne } from "drizzle-orm";

import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { currentIdentity } from "@/lib/auth/identity";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_MS,
  sessionCookie,
} from "@/lib/auth/session-cookie";
import { UnauthorizedError } from "@/lib/errors";

// Usar la app alarga la sesión, pero se escribe en la base una vez por hora.
const RENEW_AFTER_MS = 60 * 60 * 1000;

export type AuthUser = {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
};

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Una sola consulta por render, la pidan cuantos componentes la pidan. */
export const getSession = cache(async (): Promise<AuthUser | null> => {
  const identity = currentIdentity();
  if (identity) return identity;

  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  // Sin catch: un fallo de la base no es "sin sesión" (borraría la cookie).
  const id = hashToken(token);
  const now = Date.now();
  const [row] = await db
    .select({
      expiresAt: sessions.expiresAt,
      uid: users.id,
      email: users.email,
      displayName: users.displayName,
      photoUrl: users.photoUrl,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, new Date(now))))
    .limit(1);

  if (!row) return null;

  const { expiresAt, ...user } = row;
  if (expiresAt.getTime() - now < SESSION_DURATION_MS - RENEW_AFTER_MS) {
    await db
      .update(sessions)
      .set({ expiresAt: new Date(now + SESSION_DURATION_MS) })
      .where(eq(sessions.id, id));
  }
  return user;
});

export async function requireSession(): Promise<AuthUser> {
  const session = await getSession();
  if (!session) {
    throw new UnauthorizedError();
  }
  return session;
}

export async function createUserSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    expiresAt,
  });

  const cookieStore = await cookies();
  cookieStore.set(sessionCookie(token));
}

/** Cierra las sesiones del usuario en los demás dispositivos. */
export async function destroyOtherSessions(userId: string): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  await db
    .delete(sessions)
    .where(
      and(
        eq(sessions.userId, userId),
        token ? ne(sessions.id, hashToken(token)) : undefined
      )
    );
}

export async function destroyCurrentSession(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (token) {
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
  }

  cookieStore.set(sessionCookie(""));
}
