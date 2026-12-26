import * as React from "react";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { getSharedProjects } from "@/features/projects/queries";
import { getUserWorkspaces } from "@/features/workspaces/queries";
import { Sidebar } from "@/components/layout/sidebar";
import { SidebarProvider } from "@/components/layout/sidebar-provider";
import { ToasterWrapper } from "@/components/providers/toaster-wrapper";
import { PushProvider } from "@/components/providers/push-provider";
import { PwaProvider } from "@/components/providers/pwa-provider";
import { OfflineSyncProvider } from "@/components/providers/offline-sync-provider";
import { SidebarWidthUpdater } from "@/components/layout/sidebar-width-updater";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (!session) redirect("/api/auth/clear-session");

  const [sharedProjects, workspaceList, activeWorkspaceId] = await Promise.all([
    getSharedProjects(),
    getUserWorkspaces().catch(() => []),
    getActiveWorkspaceId(),
  ]);

  return (
    <SidebarProvider>
      <SidebarWidthUpdater />
      <div className="min-h-svh">
        <a
          href="#contenido"
          className="sr-only z-50 rounded-full bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:px-4! focus:py-2! focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <Sidebar
          user={session}
          sharedProjects={sharedProjects}
          workspaces={workspaceList.map(({ workspace, role }) => ({
            id: workspace.id,
            name: workspace.name,
            color: workspace.color,
            role,
          }))}
          activeWorkspaceId={activeWorkspaceId}
        />
        <div className="flex min-h-svh flex-col max-lg:pl-0 lg:pl-(--sidebar-width)">
          <main
            id="contenido"
            tabIndex={-1}
            className="w-full outline-none flex-1 px-4 py-4 sm:px-6 lg:px-8 lg:py-6"
          >
            {children}
          </main>
        </div>
        <ToasterWrapper />
        <PushProvider />
        <PwaProvider />
        <OfflineSyncProvider />
      </div>
    </SidebarProvider>
  );
}
