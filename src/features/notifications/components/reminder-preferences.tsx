"use client";

import { attempt } from "@/lib/attempt";
import * as React from "react";
import { Bell, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { Switch } from "@/components/ui/switch";
import { updateReminderPreferences } from "@/features/notifications/actions";
import type { ReminderPreferences } from "@/features/notifications/queries";
import { subscribeDevice } from "@/lib/push-client";

const noopSubscribe = () => () => {};

function getPushSupport(): NotificationPermission | "unsupported" {
  if (
    !process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ||
    !("serviceWorker" in navigator) ||
    !("PushManager" in window) ||
    !("Notification" in window)
  ) {
    return "unsupported";
  }
  return Notification.permission;
}

// shortcut: con permiso concedido se muestra "activadas" sin comprobar el registro automático;
// si ese registro llega a fallar en la práctica, comprobar aquí la suscripción real.
function DevicePush() {
  // null en el servidor y en la hidratación: el permiso solo existe en el navegador.
  const support = React.useSyncExternalStore(
    noopSubscribe,
    getPushSupport,
    () => null
  );
  const [status, setStatus] = React.useState<"idle" | "pending" | "error">(
    "idle"
  );

  function enable() {
    // Sin await previo: iOS solo muestra el diálogo dentro del propio clic.
    Notification.requestPermission()
      .then((permission) =>
        permission === "granted" ? subscribeDevice() : undefined
      )
      .then(() => setStatus("idle"))
      .catch(() => setStatus("error"));
    setStatus("pending");
  }

  if (support === null) return null;

  let message: string | null = null;
  if (support === "unsupported") {
    message =
      "Las notificaciones no son compatibles o no están configuradas. En iPhone, instala primero la app en la pantalla de inicio.";
  } else if (support === "denied") {
    message =
      "Las notificaciones están bloqueadas en el navegador. Permítelas en los ajustes del sitio.";
  } else if (support === "granted" && status === "idle") {
    message = "Notificaciones activadas en este dispositivo.";
  } else if (status === "error") {
    message = "No se pudieron activar las notificaciones. Inténtalo de nuevo.";
  }
  const canEnable =
    support === "default" || (support === "granted" && status !== "idle");

  return (
    <div className="flex flex-col items-start gap-2 pl-6.5">
      {canEnable && (
        <Button
          variant="outline"
          size="sm"
          disabled={status === "pending"}
          onClick={enable}
        >
          Activar notificaciones en este dispositivo
        </Button>
      )}
      <p aria-live="polite" className="text-xs text-muted-foreground">
        {message}
      </p>
    </div>
  );
}

export function ReminderPreferences({
  initial,
}: {
  initial: ReminderPreferences;
}) {
  const [push, setPush] = React.useState(initial.reminderPush);
  const [email, setEmail] = React.useState(initial.reminderEmail);
  const [saved, setSaved] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  async function save(next: {
    reminderPush?: boolean;
    reminderEmail?: boolean;
  }) {
    const reminderPush = next.reminderPush ?? push;
    const reminderEmail = next.reminderEmail ?? email;
    const result = await attempt(
      updateReminderPreferences({
        reminderPush,
        reminderEmail,
      })
    );
    if (result.success) {
      setSaved(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => setSaved(false), 2000);
    } else {
      setPush(push);
      setEmail(email);
      toast.add({ type: "error", title: result.error });
    }
  }

  React.useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Bell className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Notificaciones push</span>
            <span className="text-xs text-muted-foreground">
              Recibe el recordatorio al instante en tu dispositivo mientras usas
              la app.
            </span>
          </div>
        </div>
        <Switch
          aria-label="Notificaciones push"
          checked={push}
          onCheckedChange={(checked) => {
            setPush(checked);
            void save({ reminderPush: checked });
          }}
        />
      </div>

      <DevicePush />

      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Mail className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <div className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Email</span>
            <span className="text-xs text-muted-foreground">
              Recibe un correo con el recordatorio en tu bandeja de entrada.
            </span>
          </div>
        </div>
        <Switch
          aria-label="Email"
          checked={email}
          onCheckedChange={(checked) => {
            setEmail(checked);
            void save({ reminderEmail: checked });
          }}
        />
      </div>

      <p aria-live="polite" className="text-xs text-muted-foreground">
        {saved
          ? "Preferencias guardadas"
          : "Con la app abierta llegan a su hora. Si está cerrada, pueden tardar hasta un día."}
      </p>
    </div>
  );
}
