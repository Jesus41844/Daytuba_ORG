"use client";

import * as React from "react";
import Link from "next/link";
import {
  Bell,
  BellRing,
  CheckCheck,
  ClipboardList,
  Info,
  ShieldQuestion,
  MessageSquare,
  UserPlus,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { timeAgo } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/types";
import { getNotifications } from "@/features/notifications/queries";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/actions";

const POLL_INTERVAL_MS = 60_000;

const TYPE_ICONS: Record<AppNotification["type"], React.ElementType> = {
  invite: UserPlus,
  comment: MessageSquare,
  assignment: ClipboardList,
  reminder: BellRing,
  info: Info,
  approval: ShieldQuestion,
};

export function NotificationBell() {
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<AppNotification[]>([]);
  const [unread, setUnread] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);

  const refreshCount = React.useCallback(async () => {
    // Hay una campana en móvil y otra en escritorio: solo consulta la que se ve.
    if (!triggerRef.current?.offsetParent) return;
    try {
      // GET y no server actions: esas van en fila y frenarían los clics.
      const response = await fetch("/api/pulse");
      if (!response.ok) return;
      const { unread, pending } = await response.json();
      setUnread(unread);
      // Número sobre el ícono de la app instalada, donde el sistema lo admite.
      if ("setAppBadge" in navigator) await navigator.setAppBadge(pending);
    } catch {
      // silencioso: la campana nunca debe romper la navegación
    }
  }, []);

  React.useEffect(() => {
    const initial = setTimeout(() => void refreshCount(), 0);
    const refreshIfVisible = () => {
      if (document.visibilityState === "visible") void refreshCount();
    };
    const timer = setInterval(refreshIfVisible, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshIfVisible);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshIfVisible);
    };
  }, [refreshCount]);

  async function loadItems() {
    setLoading(true);
    try {
      setItems(await getNotifications());
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (next) {
      void loadItems();
      void refreshCount();
    }
  }

  function handleItemClick(notification: AppNotification) {
    if (notification.readAt) return;
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) =>
        item.id === notification.id ? { ...item, readAt: now } : item
      )
    );
    setUnread((count) => Math.max(0, count - 1));
    void markNotificationRead(notification.id);
  }

  function handleMarkAll() {
    const now = new Date().toISOString();
    setItems((prev) =>
      prev.map((item) => ({ ...item, readAt: item.readAt ?? now }))
    );
    setUnread(0);
    void markAllNotificationsRead();
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        ref={triggerRef}
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={
              unread > 0
                ? `Notificaciones, ${unread} sin leer`
                : "Notificaciones"
            }
            title="Notificaciones"
            className="group/bell relative"
          />
        }
      >
        <Bell className="group-hover/bell:animate-swing motion-reduce:animate-none!" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom" className="w-80 p-0">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-sm font-semibold">Notificaciones</span>
          {unread > 0 && (
            <button
              type="button"
              onClick={handleMarkAll}
              className="flex items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              <CheckCheck className="size-3.5" />
              Marcar todas
            </button>
          )}
        </div>
        <DropdownMenuSeparator className="my-0" />
        <div className="max-h-96 overflow-y-auto p-1">
          {loading && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              Cargando…
            </p>
          )}
          {!loading && items.length === 0 && (
            <p className="px-3 py-6 text-center text-xs text-muted-foreground">
              No tienes notificaciones
            </p>
          )}
          {!loading &&
            items.map((notification) => {
              const Icon = TYPE_ICONS[notification.type] ?? Info;
              return (
                <DropdownMenuItem
                  key={notification.id}
                  render={
                    <Link href={notification.url || "/dashboard"} />
                  }
                  onClick={() => handleItemClick(notification)}
                  className={cn(
                    "items-start gap-2.5 px-2 py-2",
                    !notification.readAt && "bg-primary/5"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full",
                      notification.readAt
                        ? "bg-muted text-muted-foreground"
                        : "bg-primary/15 text-primary"
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex items-start gap-2">
                      <span className="line-clamp-2 flex-1 text-sm font-medium">
                        {notification.title}
                      </span>
                      {!notification.readAt && (
                        <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />
                      )}
                    </span>
                    {notification.body && (
                      <span className="line-clamp-2 text-xs text-muted-foreground">
                        {notification.body}
                      </span>
                    )}
                    <span className="text-[10px] text-muted-foreground">
                      {timeAgo(notification.createdAt)}
                    </span>
                  </span>
                </DropdownMenuItem>
              );
            })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
