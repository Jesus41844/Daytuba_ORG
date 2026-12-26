"use server";

import { and, count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { db } from "@/db";
import { apiKeys } from "@/db/schema";
import { toActionError } from "@/lib/action-errors";
import { generateApiKey } from "@/lib/api-keys";
import { currentIdentity } from "@/lib/auth/identity";
import { hashToken, requireSession, type AuthUser } from "@/lib/auth/session";
import { type ActionResult, ForbiddenError } from "@/lib/errors";

const MAX_KEYS = 10;

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "El nombre es requerido")
    .max(60, "Máximo 60 caracteres"),
  canWrite: z.boolean(),
});

// Una clave no puede gestionar claves: solo una sesión del navegador.
async function requireBrowserSession(): Promise<AuthUser> {
  if (currentIdentity()) throw new ForbiddenError();
  return requireSession();
}

export async function createApiKey(data: {
  name: string;
  canWrite: boolean;
}): Promise<ActionResult<{ key: string }>> {
  try {
    const session = await requireBrowserSession();

    const parsed = createSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: parsed.error.issues[0]!.message };
    }

    // shortcut: contar y luego insertar deja pasar alguna de más con peticiones
    // simultáneas; si el tope pasa a ser de seguridad, bloquear la fila del usuario.
    const [row] = await db
      .select({ total: count() })
      .from(apiKeys)
      .where(eq(apiKeys.userId, session.uid));
    if (row!.total >= MAX_KEYS) {
      return {
        success: false,
        error: `Máximo ${MAX_KEYS} claves. Revoca una para crear otra.`,
      };
    }

    const key = generateApiKey();
    await db.insert(apiKeys).values({
      id: hashToken(key),
      userId: session.uid,
      name: parsed.data.name,
      prefix: key.slice(0, 12),
      canWrite: parsed.data.canWrite,
    });

    revalidatePath("/dashboard/settings");
    return { success: true, data: { key } };
  } catch (error) {
    return toActionError(error);
  }
}

export async function revokeApiKey(id: string): Promise<ActionResult> {
  try {
    const session = await requireBrowserSession();

    await db
      .delete(apiKeys)
      .where(
        and(
          eq(apiKeys.id, z.string().parse(id)),
          eq(apiKeys.userId, session.uid)
        )
      );

    revalidatePath("/dashboard/settings");
    return { success: true, data: undefined };
  } catch (error) {
    return toActionError(error);
  }
}
