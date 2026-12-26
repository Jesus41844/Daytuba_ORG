import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import {
  getMyProjectRoles,
  getPendingRequests,
} from "@/features/collaboration/queries";
import { getProjectsByWorkspace } from "@/features/projects/queries";
import { getUserTasks } from "@/features/tasks/queries";
import { toTaskSummary } from "@/features/tasks/lib/task-summary";
import { getUserWorkspaces } from "@/features/workspaces/queries";
import { ProjectList } from "@/features/projects/components/project-list";
import { WorkspaceFilter } from "@/features/workspaces/components/workspace-filter";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = {
  title: "Proyectos | Daytuba Tasks",
};

export default async function ProjectsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const workspaceId = getActiveWorkspaceId();
  const [activeWorkspaceId, workspaceList, projects, tasks, roles, requests] =
    await Promise.all([
      workspaceId,
      getUserWorkspaces().catch(() => []),
      workspaceId.then((id) => getProjectsByWorkspace(id).catch(() => [])),
      workspaceId.then((id) => getUserTasks({ workspaceId: id })),
      getMyProjectRoles(),
      getPendingRequests().catch(() => null),
    ]);

  const activeWorkspace = activeWorkspaceId
    ? workspaceList.find((entry) => entry.workspace.id === activeWorkspaceId)
    : undefined;
  const pendingCount = requests
    ? requests.invitations.length + requests.approvals.length
    : 0;

  const role = activeWorkspace?.role ?? null;
  const canReadWrite =
    role === null || role === "admin" || role === "member";

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title={
          activeWorkspace ? activeWorkspace.workspace.name : "Proyectos"
        }
        description={
          activeWorkspace
            ? "Proyectos y tareas del espacio de trabajo."
            : "Organiza tus tareas en proyectos o fases de trabajo."
        }
      />
      {pendingCount > 0 && (
        <Link
          href="/dashboard/requests"
          className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm font-medium transition-colors hover:bg-primary/15"
        >
          {pendingCount === 1
            ? "Tienes 1 invitación o solicitud pendiente"
            : `Tienes ${pendingCount} invitaciones o solicitudes pendientes`}
        </Link>
      )}
      <WorkspaceFilter
        workspaces={workspaceList.map(({ workspace, role: wsRole }) => ({
          id: workspace.id,
          name: workspace.name,
          color: workspace.color,
          role: wsRole,
        }))}
        activeWorkspaceId={activeWorkspaceId}
      />
      <ProjectList
        projects={projects}
        tasks={tasks.map(toTaskSummary)}
        currentUserId={session.uid}
        roles={roles}
        workspaceId={activeWorkspaceId}
        canManageWorkspace={canReadWrite}
      />
    </div>
  );
}
