import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { PageHeader } from "@/components/layout/page-header";
import { getUserCategories } from "@/features/categories/queries";
import { getProjectById } from "@/features/projects/queries";
import { TaskList } from "@/features/tasks/components/task-list";
import { getAssignableUsers, getUserTasks } from "@/features/tasks/queries";
import { getProjectAccess } from "@/lib/access";
import { getSession } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Proyecto | Daytuba Tasks",
};

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  const project = await getProjectById(id);
  if (!project) notFound();

  const [access, tasks, categories, assignees] = await Promise.all([
    getProjectAccess(id, session),
    getUserTasks({ projectId: id }),
    getUserCategories(),
    getAssignableUsers(id),
  ]);

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title={project.name}
        description={project.description ?? undefined}
      />
      <TaskList
        tasks={tasks}
        projects={[project]}
        categories={categories}
        assignees={assignees}
        projectId={id}
        canCreate={access?.readWrite ?? false}
      />
    </div>
  );
}
