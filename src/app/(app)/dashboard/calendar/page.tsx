import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { getSession } from "@/lib/auth/session";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { getTasksForCalendar } from "@/features/tasks/queries";
import { getProjectsByWorkspace } from "@/features/projects/queries";
import { getUserCategories } from "@/features/categories/queries";
import { getUserSchedule } from "@/features/schedule/actions";
import { getUserEvents } from "@/features/events/actions";
import { toTaskSummary } from "@/features/tasks/lib/task-summary";
import { CalendarView } from "@/features/tasks/components/calendar-view";

export const metadata: Metadata = {
  title: "Calendario | Daytuba Tasks",
};

export default async function CalendarPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const activeWorkspaceId = await getActiveWorkspaceId();

  const [tasks, projects, categories, scheduleBlocks, events] =
    await Promise.all([
      getTasksForCalendar(activeWorkspaceId),
      getProjectsByWorkspace(activeWorkspaceId),
      getUserCategories(),
      getUserSchedule(),
      getUserEvents(),
    ]);

  return (
    <div className="flex h-[calc(100svh-5.5rem)] min-h-[36rem] flex-col lg:h-[calc(100svh-3rem)]">
      <h1 className="sr-only">Calendario</h1>
      <CalendarView
        tasks={tasks.map(toTaskSummary)}
        projects={projects}
        categories={categories}
        scheduleBlocks={scheduleBlocks}
        events={events}
      />
    </div>
  );
}
