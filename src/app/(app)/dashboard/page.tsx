import { categoryStyle } from "@/features/categories/lib/category-style";
import type { Metadata } from "next";
import { NavLink } from "@/components/layout/nav-link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  ListTodo,
  Plus,
} from "lucide-react";

import { getSession } from "@/lib/auth/session";
import { dateKey, startOfAppWeek } from "@/lib/dates";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import { getUserTasks } from "@/features/tasks/queries";
import { toTaskSummary } from "@/features/tasks/lib/task-summary";
import { getUserCategories } from "@/features/categories/queries";
import { TaskCard } from "@/features/tasks/components/task-card";
import { ProductivityPanel } from "@/features/tasks/components/productivity-panel";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Inicio | Daytuba Tasks",
};

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const activeWorkspaceId = await getActiveWorkspaceId();

  const [tasks, categories] = await Promise.all([
    getUserTasks({ workspaceId: activeWorkspaceId }),
    getUserCategories(),
  ]);

  const today = dateKey();
  const weekStart = startOfAppWeek();

  const dueTodayCount = tasks.filter(
    (task) =>
      task.dueDate &&
      dateKey(task.dueDate) === today &&
      task.status !== "completed" &&
      task.status !== "cancelled"
  ).length;

  const now = new Date();
  const overdueCount = tasks.filter(
    (task) =>
      task.dueDate &&
      new Date(task.dueDate) < now &&
      task.status !== "completed" &&
      task.status !== "cancelled"
  ).length;

  const completedThisWeekCount = tasks.filter(
    (task) =>
      task.status === "completed" &&
      task.completedAt &&
      new Date(task.completedAt).getTime() >= weekStart.getTime()
  ).length;

  const recentTasks = [...tasks]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5);

  const stats = [
    {
      label: "Para hoy",
      href: "/dashboard/inbox",
      value: dueTodayCount,
      icon: CalendarClock,
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
      borderColor: "ring-primary/50",
    },
    {
      label: "Vencidas",
      href: "/dashboard/inbox",
      value: overdueCount,
      icon: AlertTriangle,
      iconBg: "bg-destructive/10",
      iconColor: "text-destructive",
      borderColor: "ring-destructive/50",
    },
    {
      label: "Completadas esta semana",
      href: "/dashboard/tasks?status=completed",
      value: completedThisWeekCount,
      icon: CheckCircle2,
      iconBg: "bg-emerald-500/10",
      iconColor: "text-emerald-600 dark:text-emerald-400",
      borderColor: "ring-emerald-500/50",
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <PageHeader
        title="Inicio"
        description={`Hola, ${session.displayName}. Este es el resumen de tus tareas.`}
        rightContent={
          <Button
            size="sm"
            nativeButton={false}
            render={<NavLink href="/dashboard/tasks?create=true" />}
          >
            <Plus data-icon="inline-start" />
            Nueva tarea
          </Button>
        }
      />

      <section
        aria-label="Resumen de tareas"
        className="grid grid-cols-3 gap-2 sm:gap-4"
      >
        {stats.map((stat) => (
          <Card
            key={stat.label}
            className={cn(
              "relative transition-colors hover:bg-muted/40",
              stat.borderColor
            )}
          >
            <NavLink
              href={stat.href}
              aria-label={`${stat.label}: ${stat.value}`}
              className="absolute inset-0 z-10 rounded-[inherit]"
            />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1 sm:pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground sm:text-sm">
                {stat.label}
              </CardTitle>
              <div
                className={`hidden size-8 shrink-0 items-center justify-center rounded-full sm:flex ${stat.iconBg}`}
              >
                <stat.icon className={`size-4 ${stat.iconColor}`} />
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold tabular-nums sm:text-3xl">
                {stat.value}
              </p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section aria-label="Productividad">
        <h2 className="mb-3 text-lg font-bold tracking-tight">Productividad</h2>
        <ProductivityPanel tasks={tasks} />
      </section>

      {categories.length > 0 && (
        <section aria-label="Categorías">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Categorías</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <NavLink
                  key={category.id}
                  href={`/dashboard/tasks?category=${category.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors hover:opacity-80"
                  style={categoryStyle(category.color)}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: category.color }}
                  />
                  {category.name}
                </NavLink>
              ))}
            </CardContent>
          </Card>
        </section>
      )}

      <section aria-label="Tareas recientes" className="space-y-3 sm:space-y-4">
        <h2 className="text-lg font-bold tracking-tight">Tareas recientes</h2>
        {recentTasks.length === 0 ? (
          <EmptyState
            icon={ListTodo}
            title="No hay tareas todavía"
            description="Crea tu primera tarea para empezar a organizar tu trabajo."
            action={
              <Button
                size="sm"
                nativeButton={false}
                render={<NavLink href="/dashboard/tasks?create=true" />}
              >
                <Plus data-icon="inline-start" />
                Crear tarea
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {recentTasks.map((task) => (
              <TaskCard key={task.id} task={toTaskSummary(task)} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
