"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import {
  LogOut,
  Menu,
  Home,
  CheckSquare,
  FolderOpen,
  CalendarDays,
  CalendarClock,
  Inbox,
  Settings,
  Tag,
  UserRound,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

import { cn } from "@/lib/utils";
import type { Project } from "@/types";
import type { AuthUser } from "@/lib/auth/session";
import { logout } from "@/features/auth/actions";
import { forgetDevice } from "@/lib/push-client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { NavLink } from "@/components/layout/nav-link";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { SidebarSearch } from "@/components/layout/sidebar-search";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { useSidebarWidth } from "@/components/layout/sidebar-provider";
import {
  type SidebarWorkspace,
  WorkspaceSwitcher,
} from "@/features/workspaces/components/workspace-switcher";

const NAV_ITEMS = [
  { label: "Inicio", icon: Home, href: "/dashboard" },
  { label: "Tareas", icon: CheckSquare, href: "/dashboard/tasks" },
  { label: "Proyectos", icon: FolderOpen, href: "/dashboard/projects" },
  { label: "Categorías", icon: Tag, href: "/dashboard/categories" },
  { label: "Calendario", icon: CalendarDays, href: "/dashboard/calendar" },
  { label: "Horario", icon: CalendarClock, href: "/dashboard/schedule" },
  { label: "Bandeja", icon: Inbox, href: "/dashboard/inbox" },
  { label: "Espacios", icon: Users, href: "/dashboard/workspaces" },
  { label: "Configuración", icon: Settings, href: "/dashboard/settings" },
] as const;

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join("");
}

function isActivePath(pathname: string, href: string): boolean {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({
  compact,
  sharedProjects = [],
  onNavigate,
}: {
  compact: boolean;
  sharedProjects?: Project[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegación principal" className="flex flex-col gap-0.5 px-2">
      {NAV_ITEMS.map((item) => {
        const isActive = isActivePath(pathname, item.href);
        const link = (
          <NavLink
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={isActive ? "page" : undefined}
            aria-label={compact ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-full text-sm font-medium transition-colors",
              compact ? "justify-center px-0 py-2.5" : "px-4 py-2.5",
              isActive
                ? "bg-secondary text-primary font-semibold shadow-sm"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <item.icon className="size-4 shrink-0" />
            {!compact && <span className="truncate">{item.label}</span>}
          </NavLink>
        );

        if (compact) {
          return (
            <Tooltip key={item.href}>
              <TooltipTrigger render={<div />}>{link}</TooltipTrigger>
              <TooltipContent side="right">{item.label}</TooltipContent>
            </Tooltip>
          );
        }

        return link;
      })}

      {sharedProjects.length > 0 && (
        <div className="mt-3 flex flex-col gap-0.5 border-t border-border/50 pt-3">
          {!compact && (
            <span className="px-4 pb-1 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              Compartidos
            </span>
          )}
          {sharedProjects.map((project) => {
            const href = `/dashboard/projects/${project.id}`;
            const isActive = isActivePath(pathname, href);
            const link = (
              <NavLink
                key={href}
                href={href}
                onClick={onNavigate}
                aria-current={isActive ? "page" : undefined}
                aria-label={compact ? project.name : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-full text-sm font-medium transition-colors",
                  compact ? "justify-center px-0 py-2.5" : "px-4 py-2.5",
                  isActive
                    ? "bg-secondary text-primary font-semibold shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <span
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: project.color }}
                />
                {!compact && <span className="truncate">{project.name}</span>}
              </NavLink>
            );

            if (compact) {
              return (
                <Tooltip key={href}>
                  <TooltipTrigger render={<div />}>{link}</TooltipTrigger>
                  <TooltipContent side="right">{project.name}</TooltipContent>
                </Tooltip>
              );
            }

            return link;
          })}
        </div>
      )}
    </nav>
  );
}

function SidebarUser({
  user,
  compact,
}: {
  user: AuthUser | null;
  compact: boolean;
}) {
  const [isPending, startTransition] = React.useTransition();
  const initials = user ? getInitials(user.displayName || user.email) : "?";
  const signOut = () =>
    startTransition(async () => {
      await forgetDevice();
      await logout();
    });

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-2 px-2 py-2">
        <Tooltip>
          <TooltipTrigger
            render={
              <NavLink
                href="/dashboard/settings"
                aria-label="Mi cuenta"
                className="flex items-center justify-center"
              />
            }
          >
            <Avatar size="sm">
              {user?.photoUrl ? (
                <AvatarImage src={user.photoUrl} alt={user.displayName} />
              ) : null}
              <AvatarFallback>{initials}</AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent side="right">
            {user?.displayName || "Mi cuenta"}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Cerrar sesión"
                disabled={isPending}
                onClick={signOut}
              />
            }
          >
            <LogOut className="size-4" />
          </TooltipTrigger>
          <TooltipContent side="right">Cerrar sesión</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2">
      <NavLink
        href="/dashboard/settings"
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-3 py-2.5 transition-colors hover:bg-muted/50"
      >
        <Avatar size="sm">
          {user?.photoUrl ? (
            <AvatarImage src={user.photoUrl} alt={user.displayName} />
          ) : null}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-medium">
            {user?.displayName || "Mi cuenta"}
          </span>
          <span className="truncate text-xs text-muted-foreground">
            {user?.email ?? ""}
          </span>
        </div>
        <UserRound className="size-3.5 shrink-0 text-muted-foreground" />
      </NavLink>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Cerrar sesión"
              disabled={isPending}
              onClick={signOut}
            />
          }
        >
          <LogOut />
        </TooltipTrigger>
        <TooltipContent>Cerrar sesión</TooltipContent>
      </Tooltip>
    </div>
  );
}

function ResizeHandle() {
  const { width, setWidth } = useSidebarWidth();
  const isDragging = React.useRef(false);
  const startX = React.useRef(0);
  const startWidth = React.useRef(0);

  React.useEffect(() => {
    function onMouseMove(e: MouseEvent) {
      if (!isDragging.current) return;
      const delta = e.clientX - startX.current;
      setWidth(startWidth.current + delta);
    }

    function onMouseUp() {
      if (!isDragging.current) return;
      isDragging.current = false;
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }

    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, [setWidth]);

  function onMouseDown(e: React.MouseEvent) {
    isDragging.current = true;
    startX.current = e.clientX;
    startWidth.current = width;
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Redimensionar barra lateral"
      onMouseDown={onMouseDown}
      className="group absolute top-0 right-0 z-50 h-full w-1.5 cursor-col-resize transition-colors hover:bg-primary/20 active:bg-primary/40"
    >
      <div className="mx-auto h-8 w-px rounded-full bg-border/50 transition-colors group-hover:bg-primary/50" />
    </div>
  );
}

function SidebarBody({
  user,
  compact,
  mobile = false,
  sharedProjects = [],
  workspaces = [],
  activeWorkspaceId = null,
  onNavigate,
}: {
  user: AuthUser | null;
  compact: boolean;
  mobile?: boolean;
  sharedProjects?: Project[];
  workspaces?: SidebarWorkspace[];
  activeWorkspaceId?: string | null;
  onNavigate?: () => void;
}) {
  const { collapse, expand } = useSidebarWidth();

  return (
    <TooltipProvider>
      <div className="relative flex h-full flex-col">
        <div
          className={cn(
            "flex items-center py-3",
            compact ? "flex-col gap-2 px-2" : "gap-2.5 px-4"
          )}
        >
          {!mobile && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => (compact ? expand() : collapse())}
              className="text-muted-foreground"
              title={compact ? "Expandir menú" : "Colapsar menú"}
              aria-label={compact ? "Expandir menú" : "Colapsar menú"}
            >
              {compact ? (
                <PanelLeftOpen className="size-5" />
              ) : (
                <PanelLeftClose className="size-5" />
              )}
            </Button>
          )}
          {mobile && (
            <span className="py-2 text-sm font-bold tracking-tight">
              Daytuba
            </span>
          )}
          {!compact && !mobile && (
            <>
              <span className="text-sm font-bold tracking-tight">Daytuba</span>
              <div className="ml-auto flex items-center gap-1">
                <NotificationBell />
                <ThemeToggle className="size-9" />
              </div>
            </>
          )}
          {compact && (
            <div className="flex flex-col items-center gap-2">
              <NotificationBell />
              <ThemeToggle className="size-9" />
            </div>
          )}
        </div>
        <Separator className="opacity-50" />
        {!compact && (
          <>
            <SidebarSearch />
            <Separator className="opacity-50" />
            <WorkspaceSwitcher
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              className="mx-2 my-2"
            />
          </>
        )}
        <ScrollArea className="flex-1 py-3">
          <SidebarNav
            compact={compact}
            sharedProjects={sharedProjects}
            onNavigate={onNavigate}
          />
        </ScrollArea>
        <Separator className="opacity-50" />
        <SidebarUser user={user} compact={compact} />
        {!compact && !mobile && <ResizeHandle />}
      </div>
    </TooltipProvider>
  );
}

export function Sidebar({
  user,
  sharedProjects = [],
  workspaces = [],
  activeWorkspaceId = null,
}: {
  user: AuthUser | null;
  sharedProjects?: Project[];
  workspaces?: SidebarWorkspace[];
  activeWorkspaceId?: string | null;
}) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { width, collapsed } = useSidebarWidth();
  const pathname = usePathname();
  const [prevPath, setPrevPath] = React.useState(pathname);

  // Buscar o cambiar de espacio también navega: el menú móvil se cierra siempre.
  if (pathname !== prevPath) {
    setPrevPath(pathname);
    setMobileOpen(false);
  }

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-sm lg:hidden">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger
            render={
              <Button variant="ghost" size="icon" aria-label="Abrir menú" />
            }
          >
            <Menu />
          </SheetTrigger>
          <SheetContent side="left" className="w-[260px] gap-0 p-0">
            <SheetTitle className="sr-only">Navegación</SheetTitle>
            <SidebarBody
              user={user}
              compact={false}
              mobile
              sharedProjects={sharedProjects}
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              onNavigate={() => setMobileOpen(false)}
            />
          </SheetContent>
        </Sheet>
        <span className="text-sm font-bold tracking-tight">Daytuba</span>
        <div className="ml-auto flex items-center gap-1">
          <NotificationBell />
          <ThemeToggle className="size-9" />
        </div>
      </header>

      <aside
        className="fixed inset-y-0 left-0 z-40 hidden flex-col border-r bg-background/80 backdrop-blur-sm lg:flex"
        style={{ width: `${collapsed ? 64 : width}px` }}
      >
        <SidebarBody
          user={user}
          compact={collapsed}
          sharedProjects={sharedProjects}
          workspaces={workspaces}
          activeWorkspaceId={activeWorkspaceId}
        />
      </aside>
    </>
  );
}
