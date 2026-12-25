"use client";

import { useEffect, useRef } from "react";

import { subscribeDevice } from "@/lib/push-client";

// Nunca pide permiso (iPhone exige un gesto): eso lo hace el botón de Configuración.
export function PushProvider() {
  const registeredRef = useRef(false);

  useEffect(() => {
    if (registeredRef.current) return;
    registeredRef.current = true;

    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
    if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return;
    if (window.Notification?.permission !== "granted") return;

    // Un fallo de push nunca debe romper la app.
    subscribeDevice().catch(() => undefined);
  }, []);

  return null;
}
