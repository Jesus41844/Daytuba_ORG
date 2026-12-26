import { NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@/db";
import { pushSubscriptions } from "@/db/schema";
import { getSession } from "@/lib/auth/session";

// El servidor hará peticiones a `endpoint`: solo https y de longitud razonable.
const subscriptionSchema = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  p256dh: z.string().min(1).max(256),
  auth: z.string().min(1).max(256),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 });
  }

  const parsed = subscriptionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Suscripción inválida" },
      { status: 400 }
    );
  }
  const { endpoint, p256dh, auth } = parsed.data;

  const now = new Date();
  await db
    .insert(pushSubscriptions)
    .values({
      userId: session.uid,
      endpoint,
      p256dh,
      auth,
      createdAt: now,
    })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      // El navegador es el mismo pero puede haber entrado otro usuario.
      set: { userId: session.uid, p256dh, auth },
    });

  return NextResponse.json({ ok: true });
}