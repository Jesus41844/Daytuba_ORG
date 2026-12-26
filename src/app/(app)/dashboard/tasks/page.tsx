import type { Metadata } from "next";
import { NavLink } from "@/components/layout/nav-link";
import { redirect } from "next/navigation";
import { Archive, Kanban, List, UserRound } from "lucide-react";

import { getSession } from "@/lib/auth/session";
import { getActiveWorkspaceId } from "@/lib/active-workspace";
import {
  getUserTasks,
  getAssignableUsers,
  type TaskFilters,
} from "@/features/tasks/queries";
import { getProjectsByWorkspace } from "@/features/projects/queries";
import { categoryStyle } from "@/features/categories/lib/category-style";
import { getUserCategories } from "@/features/categories/queries";
import { TaskList } from "@/features/tasks/components/task-list";
import { FiltersPanel } from "@/features/tasks/components/filters-panel";
import { toTaskSummary } from "@/features/tasks/lib/task-summary";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Tareas | Daytuba Tasks",
};

const STATUS_FILTERS = [
  { value: "", label: "Todas" },
  { value: "pending", label: "Pendientes" },
  { value: "in_progress", label: "En progreso" },
  { value: "review", label: "En revisión" },
  { value: "completed", label: "Completadas" },
  { value: "cancelled", label: "Canceladas" },
] as const;

const PRIORITY_FILTERS = [
  { value: "", label: "Todas" },
  { value: "urgent", label: "Urgente" },
  { value: "high", label: "Alta" },
  { value: "medium", label: "Media" },
  { value: "low", label: "Baja" },
] as const;

type SearchParams = Promise<{
  status?: string;
  priority?: string;
  category?: string;
  assignee?: string;
  create?: string;
  view?: string;
}>;

type FilterHrefParams = {
  status?: string;
  priority?: string;
  category?: string;
  assignee?: string;
  view?: string;
};

function buildHref({
  status,
  priority,
  category,
  assignee,
  view,
}: FilterHrefParams) {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (priority) params.set("priority", priority);
  if (category) params.set("category", category);
  if (assignee) params.set("assignee", assignee);
  if (view) params.set("view", view);
  const qs = params.toString();
  return qs ? `/dashboard/tasks?${qs}` : "/dashboard/tasks";
}

function FilterPill({
  href,
  active,
  color,
  children,
}: {
  href: string;
  active: boolean;
  color?: string;
  children: React.ReactNode;
}) {
  return (
    <NavLink
      href={href}
      aria-current={active ? "true" : undefined}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
        active
          ? cn(
              "shadow-sm",
              color ? "ring-1" : "bg-primary text-primary-foreground"
            )
          : "bg-background text-muted-foreground hover:bg-muted ring-1 ring-border/50"
      )}
      style={active && color ? categoryStyle(color) : undefined}
    >
      {children}
    </NavLink>
  );
}

function FilterRow({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3"
    >
      <span className="w-20 shrink-0 text-xs font-medium text-muted-foreground">
        {label}
      </span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

export default async function TasksPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const activeWorkspaceId = await getActiveWorkspaceId();

  const { status, priority, category, assignee, create, view } =
    await searchParams;
  const activeView = view === "kanban" ? "kanban" : ("list" as const);

  // En Kanban las columnas ya son los estados.
  const validStatus =
    activeView === "list" && STATUS_FILTERS.some((f) => f.value === status)
      ? (status as NonNullable<TaskFilters["status"]>)
      : undefined;
  const validPriority = PRIORITY_FILTERS.some((f) => f.value === priority)
    ? (priority as NonNullable<TaskFilters["priority"]>)
    : undefined;
  const assignedToMe = assignee === "me";

  const [tasks, projects, categories, assignees] = await Promise.all([
    getUserTasks({
      status: validStatus,
      priority: validPriority,
      categoryId: category,
      assigneeId: assignedToMe ? session.uid : undefined,
      workspaceId: activeWorkspaceId,
    }),
    getProjectsByWorkspace(activeWorkspaceId),
    getUserCategories(),
    getAssignableUsers(),
  ]);

  const activeStatus = validStatus ?? "";
  const activePriority = validPriority ?? "";
  const activeCategory = category ?? "";
  const activeFilters = [
    activeStatus,
    activePriority,
    activeCategory,
    assignedToMe,
  ].filter(Boolean).length;
  const hrefWith = (changes: FilterHrefParams) =>
    buildHref({
      status: activeStatus,
      priority: activePriority,
      category: activeCategory,
      assignee: assignedToMe ? "me" : "",
      view: activeView,
      ...changes,
    });

  return (
    <div className="flex flex-col gap-4 sm:gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader
          title="Tareas"
          description="Todas tus tareas, organizadas por estado y prioridad."
        />
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-full bg-muted p-0.5 text-muted-foreground ring-1 ring-border/50">
            <NavLink
              href={hrefWith({ view: "" })}
              aria-current={activeView === "list" ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                activeView === "list"
                  ? "bg-background text-foreground shadow-sm"
                  : "hover:text-foreground"
              )}
            >
              <List className="size-3.5" />
              Lista
            </NavLink>
            <NavLink
              href={hrefWith({ view: "kanban" })}
              aria-current={activeView === "kanban" ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                activeView === "kanban"
                  ? "bg-background text-foreground shadow-sm"
                  : "hover:text-foreground"
              )}
            >
              <Kanban className="size-3.5" />
              Kanban
            </NavLink>
          </div>
          <Button
            variant="ghost"
            size="sm"
            nativeButton={false}
            render={<NavLink href="/dashboard/tasks/archived" />}
          >
            <Archive data-icon="inline-start" />
            Archivadas
          </Button>
        </div>
      </div>

      <FiltersPanel activeCount={activeFilters}>
        {activeView === "list" && (
          <FilterRow label="Estado">
            {STATUS_FILTERS.map((filter) => (
              <FilterPill
                key={filter.label}
                href={hrefWith({ status: filter.value })}
                active={filter.value === activeStatus}
              >
                {filter.label}
              </FilterPill>
            ))}
          </FilterRow>
        )}

        <FilterRow label="Prioridad">
          {PRIORITY_FILTERS.map((filter) => (
            <FilterPill
              key={filter.label}
              href={hrefWith({ priority: filter.value })}
              active={filter.value === activePriority}
            >
              {filter.label}
            </FilterPill>
          ))}
        </FilterRow>

        <FilterRow label="Asignación">
          <FilterPill href={hrefWith({ assignee: "" })} active={!assignee}>
            Todas
          </FilterPill>
          <FilterPill href={hrefWith({ assignee: "me" })} active={assignedToMe}>
            <UserRound className="size-3.5" />
            Asignadas a mí
          </FilterPill>
        </FilterRow>

        {categories.length > 0 && (
          <FilterRow label="Categorías">
            <FilterPill
              href={hrefWith({ category: "" })}
              active={!activeCategory}
            >
              Todas
            </FilterPill>
            {categories.map((c) => (
              <FilterPill
                key={c.id}
                href={hrefWith({ category: c.id })}
                active={c.id === activeCategory}
                color={c.color}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: c.color }}
                />
                {c.name}
              </FilterPill>
            ))}
          </FilterRow>
        )}
      </FiltersPanel>

      <TaskList
        tasks={tasks.map(toTaskSummary)}
        projects={projects}
        categories={categories}
        assignees={assignees}
        autoOpen={create === "true"}
        kanban={activeView === "kanban"}
        filtered={activeFilters > 0}
      />
    </div>
  );
}
