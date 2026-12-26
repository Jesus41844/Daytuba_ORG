"use client";

import { useState, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { CalendarHeader } from "./calendar-header";
import {
  CalendarFilters,
  EMPTY_CALENDAR_FILTERS,
  type CalendarFilterState,
} from "./calendar-filters";
import { MonthView } from "./month-view";
import { TimeGridView } from "./time-grid-view";
import type { Category, Project, TaskSummary } from "@/types";
import type { ScheduleBlock } from "@/features/schedule/types";
import type { CalendarEvent } from "@/features/events/types";
import { dateKey } from "@/lib/dates";
import {
  addMonths,
  getWeekDates,
  localDateKey,
  parseDateKey,
} from "../lib/calendar-utils";

const EventDialog = dynamic(
  () =>
    import("@/features/events/components/event-dialog").then(
      (m) => m.EventDialog
    ),
  {
    loading: () => (
      <div
        role="status"
        className="fixed inset-0 z-50 grid place-items-center bg-black/50 text-sm text-white"
      >
        Cargando…
      </div>
    ),
  }
);

type ViewMode = "day" | "week" | "month";

type CalendarViewProps = {
  tasks: TaskSummary[];
  scheduleBlocks: ScheduleBlock[];
  events: CalendarEvent[];
  projects: Project[];
  categories: Category[];
};

export function CalendarView({
  tasks,
  scheduleBlocks,
  events,
  projects,
  categories,
}: CalendarViewProps) {
  const searchParams = useSearchParams();

  const initialDate = useMemo(() => {
    const date = parseDateKey(searchParams.get("date") ?? "");
    return Number.isNaN(date.getTime()) ? new Date() : date;
  }, [searchParams]);

  const [currentDate, setCurrentDate] = useState(initialDate);
  const [viewMode, setViewMode] = useState<ViewMode>("month");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogInitialDate, setDialogInitialDate] = useState<
    string | undefined
  >();
  const [dialogInitialStartTime, setDialogInitialStartTime] = useState<
    string | undefined
  >();
  const [dialogInitialEndTime, setDialogInitialEndTime] = useState<
    string | undefined
  >();
  const [dialogEditingEvent, setDialogEditingEvent] =
    useState<CalendarEvent | null>(null);

  const [localEvents, setLocalEvents] = useState<CalendarEvent[]>(events);
  const [filters, setFilters] = useState<CalendarFilterState>(
    EMPTY_CALENDAR_FILTERS
  );

  const filteredTasks = useMemo(() => {
    return tasks.filter((task) => {
      if (filters.status && task.status !== filters.status) return false;
      if (filters.priority && task.priority !== filters.priority) return false;
      if (filters.projectId && task.projectId !== filters.projectId)
        return false;
      if (filters.categoryId && !task.categories.includes(filters.categoryId))
        return false;
      if (
        filters.from &&
        (!task.dueDate || dateKey(task.dueDate) < filters.from)
      )
        return false;
      if (filters.to && (!task.dueDate || dateKey(task.dueDate) > filters.to))
        return false;
      return true;
    });
  }, [tasks, filters]);

  const filteredEvents = useMemo(() => {
    if (!filters.from && !filters.to) return localEvents;
    return localEvents.filter((evt) => {
      if (evt.dayOfWeek !== null || !evt.date) return true;
      if (filters.from && evt.date < filters.from) return false;
      if (filters.to && evt.date > filters.to) return false;
      return true;
    });
  }, [localEvents, filters.from, filters.to]);

  const move = useCallback(
    (step: 1 | -1) => {
      setCurrentDate((current) => {
        if (viewMode === "month") return addMonths(current, step);
        const next = new Date(current);
        next.setDate(next.getDate() + step * (viewMode === "week" ? 7 : 1));
        return next;
      });
    },
    [viewMode]
  );

  const gridDates = useMemo(
    () => (viewMode === "week" ? getWeekDates(currentDate) : [currentDate]),
    [viewMode, currentDate]
  );

  const handleToday = useCallback(() => {
    setCurrentDate(new Date());
  }, []);

  function openSlotDialog(date: Date, startTime: string) {
    const hour = parseInt(startTime, 10);
    setDialogInitialDate(localDateKey(date));
    setDialogInitialStartTime(startTime);
    setDialogInitialEndTime(
      hour === 23 ? "23:59" : `${String(hour + 1).padStart(2, "0")}:00`
    );
    setDialogEditingEvent(null);
    setDialogOpen(true);
  }

  function openDay(date: Date) {
    setCurrentDate(date);
    setViewMode("day");
  }

  function handleEventClick(evt: CalendarEvent) {
    setDialogEditingEvent(evt);
    setDialogOpen(true);
  }

  function handleEventSaved(evt: CalendarEvent) {
    setLocalEvents((prev) => {
      const idx = prev.findIndex((e) => e.id === evt.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = evt;
        return next;
      }
      return [...prev, evt];
    });
  }

  function handleEventDeleted(id: string) {
    setLocalEvents((prev) => prev.filter((e) => e.id !== id));
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <CalendarHeader
        currentDate={currentDate}
        viewMode={viewMode}
        onPrev={() => move(-1)}
        onNext={() => move(1)}
        onToday={handleToday}
        onViewChange={setViewMode}
        onAddEvent={() => openSlotDialog(currentDate, "09:00")}
      />

      <CalendarFilters
        filters={filters}
        onChange={setFilters}
        projects={projects}
        categories={categories}
        matchCount={filteredTasks.length}
      />

      <div className="flex-1 min-h-0 overflow-hidden">
        {viewMode === "month" ? (
          <MonthView
            currentDate={currentDate}
            tasks={filteredTasks}
            events={filteredEvents}
            onDayClick={openDay}
            onCellClick={(date) => openSlotDialog(date, "09:00")}
            onEventClick={handleEventClick}
          />
        ) : (
          <TimeGridView
            key={viewMode}
            dates={gridDates}
            tasks={filteredTasks}
            scheduleBlocks={scheduleBlocks}
            events={filteredEvents}
            onDayClick={openDay}
            onSlotClick={openSlotDialog}
            onEventClick={handleEventClick}
          />
        )}
      </div>

      {dialogOpen && (
        <EventDialog
          open
          onClose={() => setDialogOpen(false)}
          onSaved={handleEventSaved}
          onDeleted={handleEventDeleted}
          initialDate={dialogInitialDate}
          initialStartTime={dialogInitialStartTime}
          initialEndTime={dialogInitialEndTime}
          editingEvent={dialogEditingEvent}
        />
      )}
    </div>
  );
}
