// Suscripción Web Push de este dispositivo. Solo para componentes client.
import { clearQueue } from "@/lib/offline-queue";

/** Requiere el permiso ya concedido. Siempre hace el POST: así la suscripción queda a nombre del usuario actual. */
export async function subscribeDevice(): Promise<void> {
  await navigator.serviceWorker.register("/sw.js");
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY,
    }));

  const { endpoint, keys } = subscription.toJSON();
  const response = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint, p256dh: keys?.p256dh, auth: keys?.auth }),
  });
  if (!response.ok) throw new Error("No se pudo registrar la suscripción");
}

async function removeSubscription(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration();
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  // En paralelo: si el servidor no responde, el navegador igual se da de baja.
  await Promise.allSettled([
    fetch("/api/push/unsubscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: subscription.endpoint }),
      keepalive: true,
    }),
    subscription.unsubscribe(),
  ]);
}

async function clearPageCaches(): Promise<void> {
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key.startsWith("daytuba-") && key.endsWith("-pages"))
      .map((key) => caches.delete(key))
  );
}

/** Antes de cerrar sesión. Mejor esfuerzo: nunca falla ni tarda más de `timeoutMs`. */
export async function forgetDevice(timeoutMs = 2000): Promise<void> {
  await Promise.race([
    Promise.allSettled([removeSubscription(), clearPageCaches(), clearQueue()]),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
