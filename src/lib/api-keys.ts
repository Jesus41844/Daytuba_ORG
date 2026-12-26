import { randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";

import { db } from "@/db";
import { apiKeys, users } from "@/db/schema";
import { hashToken, type AuthUser } from "@/lib/auth/session";

export function generateApiKey(): string {
  return `dtb_${randomBytes(32).toString("base64url")}`;
}

/** Solo el header Authorization: una clave en la URL acabaría en los logs. */
export async function authenticateApiKey(
  request: Request
): Promise<{ user: AuthUser; keyId: string; canWrite: boolean } | null> {
  const key = /^Bearer (dtb_[\w-]+)$/.exec(
    request.headers.get("authorization") ?? ""
  )?.[1];
  if (!key) return null;

  const [row] = await db
    .update(apiKeys)
    .set({ lastUsedAt: new Date() })
    .from(users)
    .where(and(eq(apiKeys.id, hashToken(key)), eq(users.id, apiKeys.userId)))
    .returning({
      keyId: apiKeys.id,
      canWrite: apiKeys.canWrite,
      uid: users.id,
      email: users.email,
      displayName: users.displayName,
      photoUrl: users.photoUrl,
    });
  if (!row) return null;

  const { keyId, canWrite, ...user } = row;
  return { user, keyId, canWrite };
}

export async function revokeUserApiKeys(
  userId: string,
  tx: Pick<typeof db, "delete"> = db
): Promise<void> {
  await tx.delete(apiKeys).where(eq(apiKeys.userId, userId));
}
