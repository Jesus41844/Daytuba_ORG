"use server";

import { safeRedirect } from "@/lib/auth/safe-redirect";
import { randomBytes, randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { and, eq, gt } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import sharp from "sharp";
import { z } from "zod";

import { db } from "@/db";
import { passwordResetTokens, sessions, users } from "@/db/schema";
import { revokeUserApiKeys } from "@/lib/api-keys";
import {
  createUserSession,
  destroyCurrentSession,
  destroyOtherSessions,
  hashToken,
  requireSession,
} from "@/lib/auth/session";
import { deleteBlobUrl, IMAGE_MAX_SIZE_BYTES, putPublic } from "@/lib/blob";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import type { ActionResult } from "@/lib/errors";
import { clearRateLimit, clientIp, hitRateLimit } from "@/lib/rate-limit";
import { getAppBaseUrl } from "@/lib/reminders";
import { loginSchema, registerSchema } from "@/lib/validations";

const BCRYPT_ROUNDS = 12;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_SIZE = IMAGE_MAX_SIZE_BYTES;
const PHOTO_SIZE = 256;
const QUARTER_HOUR_MS = 15 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const TOO_MANY_ATTEMPTS =
  "Demasiados intentos. Espera unos minutos y vuelve a probar.";

const profileSchema = z.object({
  displayName: z.string().min(2).max(100).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export async function login(
  email: string,
  password: string,
  redirectTo?: string | null
): Promise<ActionResult<void>> {
  const parsed = loginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { success: false, error: "Email o contraseña inválidos" };
  }

  let authenticated = false;

  try {
    const email = parsed.data.email.toLowerCase();
    const ip = await clientIp();
    const emailHash = hashToken(email);
    const pairKey = `login:${emailHash}:${ip}`;

    // En este orden y cortando al primer bloqueo: así una sola IP bloqueada no
    // sigue sumando al contador del email (dejaría fuera a su dueño).
    // Se cuenta antes de comparar para que las ráfagas en paralelo no pasen.
    if (
      (await hitRateLimit(pairKey, 10, QUARTER_HOUR_MS)) ||
      (await hitRateLimit(`login-ip:${ip}`, 100, QUARTER_HOUR_MS)) ||
      (await hitRateLimit(`login-email:${emailHash}`, 100, QUARTER_HOUR_MS))
    ) {
      return { success: false, error: TOO_MANY_ATTEMPTS };
    }

    const rows = await db
      .select({ id: users.id, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    const user = rows[0];

    if (user?.passwordHash) {
      authenticated = await compare(parsed.data.password, user.passwordHash);
    }

    if (!authenticated) {
      return {
        success: false,
        error: "Credenciales inválidas. Verifica tu email y contraseña.",
      };
    }

    await clearRateLimit(pairKey);
    await createUserSession(user!.id);
  } catch (error) {
    console.error("Error logging in:", error);
    return {
      success: false,
      error: "No se pudo iniciar sesión. Intenta de nuevo.",
    };
  }

  redirect(safeRedirect(redirectTo));
}

export async function register(
  displayName: string,
  email: string,
  password: string
): Promise<ActionResult<void>> {
  const parsed = registerSchema.safeParse({
    displayName,
    email,
    password,
    confirmPassword: password,
  });
  if (!parsed.success) {
    return { success: false, error: "Datos de registro inválidos" };
  }

  try {
    if (await hitRateLimit(`register-ip:${await clientIp()}`, 30, HOUR_MS)) {
      return { success: false, error: TOO_MANY_ATTEMPTS };
    }

    const normalizedEmail = parsed.data.email.toLowerCase();

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing.length > 0) {
      return { success: false, error: "Ya existe una cuenta con este email." };
    }

    const passwordHash = await hash(parsed.data.password, BCRYPT_ROUNDS);

    const inserted = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        displayName: parsed.data.displayName,
        passwordHash,
      })
      .returning({ id: users.id });

    await createUserSession(inserted[0]!.id);
  } catch (error) {
    console.error("Error registering:", error);
    return {
      success: false,
      error: "No se pudo crear la cuenta. Intenta de nuevo.",
    };
  }

  redirect("/dashboard");
}

export async function logout(): Promise<void> {
  await destroyCurrentSession();
  redirect("/login");
}

export async function updateUserProfile(data: {
  displayName?: string;
}): Promise<ActionResult<void>> {
  try {
    const session = await requireSession();

    const parsed = profileSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: "Datos de perfil inválidos" };
    }

    await db
      .update(users)
      .set({
        ...(parsed.data.displayName !== undefined && {
          displayName: parsed.data.displayName,
        }),
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.uid));

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Error updating profile:", error);
    return { success: false, error: "No se pudo actualizar el perfil." };
  }
}

export async function changePassword(data: {
  currentPassword: string;
  newPassword: string;
}): Promise<ActionResult<void>> {
  try {
    const session = await requireSession();

    const parsed = changePasswordSchema.safeParse(data);
    if (!parsed.success) {
      return { success: false, error: "La nueva contraseña es demasiado débil." };
    }

    if (await hitRateLimit(`password:${session.uid}`, 10, QUARTER_HOUR_MS)) {
      return { success: false, error: TOO_MANY_ATTEMPTS };
    }

    const rows = await db
      .select({ passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.id, session.uid))
      .limit(1);

    const user = rows[0];

    if (!user?.passwordHash) {
      return { success: false, error: "No hay sesión activa" };
    }

    const valid = await compare(
      parsed.data.currentPassword,
      user.passwordHash
    );

    if (!valid) {
      return { success: false, error: "La contraseña actual es incorrecta." };
    }

    const newPasswordHash = await hash(parsed.data.newPassword, BCRYPT_ROUNDS);

    await db
      .update(users)
      .set({ passwordHash: newPasswordHash, updatedAt: new Date() })
      .where(eq(users.id, session.uid));

    await destroyOtherSessions(session.uid);
    // Después de cerrar sesiones: así una robada no crea otra clave entremedias.
    await revokeUserApiKeys(session.uid);
    await db
      .delete(passwordResetTokens)
      .where(eq(passwordResetTokens.userId, session.uid));

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Error changing password:", error);
    return { success: false, error: "No se pudo cambiar la contraseña." };
  }
}

export async function requestPasswordReset(
  email: string
): Promise<ActionResult<void>> {
  const parsed = loginSchema.shape.email.safeParse(email);
  if (!parsed.success) {
    return { success: false, error: "Email inválido" };
  }
  if (!isEmailConfigured()) {
    return {
      success: false,
      error: "La recuperación de contraseña no está disponible en este momento.",
    };
  }

  const normalizedEmail = parsed.data.toLowerCase();

  try {
    if (
      (await hitRateLimit(`reset-ip:${await clientIp()}`, 30, HOUR_MS)) ||
      (await hitRateLimit(`reset-email:${hashToken(normalizedEmail)}`, 3, HOUR_MS))
    ) {
      return { success: false, error: TOO_MANY_ATTEMPTS };
    }
  } catch (error) {
    console.error("Error requesting password reset:", error);
    return { success: false, error: "No se pudo procesar la solicitud." };
  }

  // Después de responder: ni la respuesta ni su tiempo revelan si la cuenta existe.
  after(async () => {
    try {
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, normalizedEmail))
        .limit(1);
      if (!user) return;

      const token = randomBytes(32).toString("base64url");
      await db.insert(passwordResetTokens).values({
        id: hashToken(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + HOUR_MS),
      });

      // getAppBaseUrl sale del entorno, nunca del header Host (falsificable).
      const url = `${getAppBaseUrl()}/reset-password?token=${token}`;
      await sendEmail({
        to: normalizedEmail,
        subject: "Restablece tu contraseña de Daytuba",
        text: `Para elegir una nueva contraseña abre este enlace (válido 1 hora):\n${url}\n\nSi no lo pediste, ignora este correo.`,
        html: `<p>Para elegir una nueva contraseña abre este enlace (válido 1 hora):</p><p><a href="${url}">Restablecer contraseña</a></p><p>Si no lo pediste, ignora este correo.</p>`,
      });
    } catch (error) {
      console.error("Error sending password reset:", error);
    }
  });

  return { success: true, data: undefined };
}

export async function resetPassword(
  token: string,
  newPassword: string
): Promise<ActionResult<void>> {
  const parsed = changePasswordSchema.shape.newPassword.safeParse(newPassword);
  if (!parsed.success || typeof token !== "string") {
    return { success: false, error: "La nueva contraseña es demasiado débil." };
  }

  try {
    const changed = await db.transaction(async (tx) => {
      // Borrar y leer en una sola sentencia: el token sirve una sola vez.
      const [row] = await tx
        .delete(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.id, hashToken(token)),
            gt(passwordResetTokens.expiresAt, new Date())
          )
        )
        .returning({ userId: passwordResetTokens.userId });
      if (!row) return false;

      await tx
        .update(users)
        .set({
          passwordHash: await hash(parsed.data, BCRYPT_ROUNDS),
          updatedAt: new Date(),
        })
        .where(eq(users.id, row.userId));
      await tx
        .delete(passwordResetTokens)
        .where(eq(passwordResetTokens.userId, row.userId));
      await tx.delete(sessions).where(eq(sessions.userId, row.userId));
      await revokeUserApiKeys(row.userId, tx);
      return true;
    });

    if (!changed) {
      return {
        success: false,
        error: "El enlace no es válido o ya caducó.",
        code: "INVALID_TOKEN",
      };
    }
    return { success: true, data: undefined };
  } catch (error) {
    console.error("Error resetting password:", error);
    return { success: false, error: "No se pudo cambiar la contraseña." };
  }
}

export async function uploadProfilePhoto(
  file: File
): Promise<ActionResult<{ photoUrl: string }>> {
  try {
    const session = await requireSession();

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      return {
        success: false,
        error: "Formato no soportado. Usa JPEG, PNG o WebP.",
      };
    }

    if (file.size > MAX_IMAGE_SIZE) {
      return {
        success: false,
        error: "La imagen no puede superar 4 MB.",
      };
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    const resized = await sharp(buffer)
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: "cover", position: "centre" })
      .webp()
      .toBuffer();

    // Nombre único: Vercel Blob no sobrescribe una clave existente.
    const key = `uploads/profiles/${session.uid}.${randomUUID()}.webp`;
    const photoUrl = await putPublic(key, resized, "image/webp");

    const prev = await db
      .select({ photoUrl: users.photoUrl })
      .from(users)
      .where(eq(users.id, session.uid))
      .limit(1);

    await db
      .update(users)
      .set({ photoUrl, updatedAt: new Date() })
      .where(eq(users.id, session.uid));
    await deleteBlobUrl(prev[0]?.photoUrl, `uploads/profiles/${session.uid}.`);

    revalidatePath("/(app)", "layout");

    return { success: true, data: { photoUrl } };
  } catch (error) {
    console.error("Error uploading profile photo:", error);
    return { success: false, error: "No se pudo subir la foto." };
  }
}

export async function deleteProfilePhoto(): Promise<ActionResult<void>> {
  try {
    const session = await requireSession();

    const prev = await db
      .select({ photoUrl: users.photoUrl })
      .from(users)
      .where(eq(users.id, session.uid))
      .limit(1);
    await deleteBlobUrl(prev[0]?.photoUrl, `uploads/profiles/${session.uid}.`);

    await db
      .update(users)
      .set({ photoUrl: null, updatedAt: new Date() })
      .where(eq(users.id, session.uid));

    revalidatePath("/(app)", "layout");

    return { success: true, data: undefined };
  } catch (error) {
    console.error("Error deleting profile photo:", error);
    return { success: false, error: "No se pudo borrar la foto." };
  }
}
