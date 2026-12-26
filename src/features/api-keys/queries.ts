import { desc, eq } from "drizzle-orm";

import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";

export async function getApiKeys() {
  const session = await requireSession();

  return db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      prefix: apiKeys.prefix,
      canWrite: apiKeys.canWrite,
      createdAt: apiKeys.createdAt,
      lastUsedAt: apiKeys.lastUsedAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, session.uid))
    .orderBy(desc(apiKeys.createdAt));
}

export type ApiKeySummary = Awaited<ReturnType<typeof getApiKeys>>[number];
