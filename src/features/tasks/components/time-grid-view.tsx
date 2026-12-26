"use client";

import { useEffect, useMemo, useRef } from "react";
import { FileText } from "lucide-react";
import { dateKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { TaskSummary } from "@/types";
import type { ScheduleBlock } from "@/features/schedule/types";
import type { CalendarEvent } from "@/features/events/types";
import { DAY_NAMES_SHORT } from "@/features/schedule/types";
import {
  formatTime,
  isToday,
  layoutLanes,
  localDateKey,
  minutesToPixels,
  PRIORITY_ORDER,
  timeToMinutes,
  HOUR_HEIGHT,
  HOURS,
} from "../lib/calendar-utils";
import { CalendarTask } from "./calendar-task";

type TimeGridViewProps = {
  /** Un día (vista Día) o siete (vista Semana). */
  dates: Date[];
  tasks: TaskSummary[];
  scheduleBlocks: ScheduleBlock[];
  events: CalendarEvent[];
  onDayClick: (date: Date) => void;
  onSlotClick: (date: Date, startTime: string) => void;
  onEventClick: (event: CalendarEvent) => void;
};

export function TimeGridView({
  dates,
  tasks,
  scheduleBlocks,
  events,
  onDayClick,
  onSlotClick,
  onEventClick,
}: TimeGridViewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const now = new Date();
  const single = dates.length === 1;
  const gridColumns = {
    gridTemplateColumns: `4rem repeat(${dates.length}, minmax(0, 1fr))`,
  };

  // Abre cerca de la hora actual, pero nunca en plena madrugada.
  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop =
      Math.max(6, new Date().getHours() - 1) * HOUR_HEIGHT;
  }, []);

  const columns = useMemo(
    () =>
      dates.map((date) => {
        const dow = date.getDay();
        const key = localDateKey(date);
        return {
          date,
          key,
          tasks: tasks
            .filter((t) => t.dueDate && dateKey(t.dueDate) === key)
            .sort(
              (a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]
            ),
          items: layoutLanes([
            ...scheduleBlocks
              .filter((b) => b.dayOfWeek === dow)
              .map((block) => ({
                id: `b-${block.id}`,
                title: block.name,
                color: block.color,
                startTime: block.startTime,
                endTime: block.endTime,
                block,
                event: null,
              })),
            ...events
              .filter((e) => (e.date ? e.date === key : e.dayOfWeek === dow))
              .map((event) => ({
                id: `e-${event.id}`,
                title: event.title,
                color: event.color,
                startTime: event.startTime,
                endTime: event.endTime,
                block: null,
                event,
              })),
          ]),
        };
      }),
    [dates, tasks, scheduleBlocks, events]
  );

  return (
    <div ref={scrollRef} className="h-full overflow-y-auto">
      <div
        className="sticky top-0 z-40 grid border-b border-border/50 bg-background"
        style={gridColumns}
      >
        <div className="self-end pr-2 pb-1.5 text-right text-[10px] text-muted-foreground">
          {columns.some((col) => col.tasks.length > 0) && "Vencen"}
        </div>
        {columns.map((col) => (
          <div
            key={col.key}
            className="flex min-w-0 flex-col border-l border-border/50"
          >
            {!single && (
              <button
                type="button"
                onClick={() => onDayClick(col.date)}
                aria-label={`Ver el ${col.date.toLocaleDateString("es-PA", { weekday: "long", day: "numeric", month: "long" })}`}
                className="flex flex-col items-center py-2 transition-colors hover:bg-muted/50"
              >
                <span className="text-[10px] font-medium text-muted-foreground uppercase">
                  {DAY_NAMES_SHORT[col.date.getDay()]}
                </span>
                <span
                  className={cn(
                    "mt-0.5 flex size-8 items-center justify-center rounded-full text-sm font-medium",
                    isToday(col.date) &&
                      "bg-primary font-bold text-primary-foreground"
                  )}
                >
                  {col.date.getDate()}
                </span>
              </button>
            )}
            {(single || col.tasks.length > 0) && (
              <div className="flex max-h-28 flex-col gap-0.5 overflow-y-auto p-1">
                {col.tasks.map((task) => (
                  <CalendarTask key={task.id} task={task} />
                ))}
                {single && col.tasks.length === 0 && (
                  <p className="px-1 text-xs text-muted-foreground">
                    Ninguna tarea vence este día.
                  </p>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div
        className="grid"
        style={{ ...gridColumns, height: HOURS.length * HOUR_HEIGHT }}
      >
        <div className="relative">
          {HOURS.slice(1).map((hour) => (
            <div
              key={hour}
              className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground"
              style={{ top: hour * HOUR_HEIGHT }}
            >
              {formatTime(`${hour}:00`)}
            </div>
          ))}
        </div>

        {columns.map((col) => (
          <div
            key={col.key}
            className={cn(
              "relative border-l border-border/50",
              isToday(col.date) && "bg-primary/[0.03]"
            )}
          >
            {HOURS.map((hour) => (
              <div
                key={hour}
                className="cursor-pointer border-b border-border/50 transition-colors hover:bg-muted/30"
                style={{ height: HOUR_HEIGHT }}
                onClick={() =>
                  onSlotClick(col.date, `${String(hour).padStart(2, "0")}:00`)
                }
              />
            ))}

            {col.items.map(({ item, lane, lanes }) => {
              const start = timeToMinutes(item.startTime);
              const height = Math.max(
                minutesToPixels(
                  timeToMinutes(item.endTime) - start,
                  HOUR_HEIGHT
                ),
                24
              );
              const time = `${formatTime(item.startTime)} – ${formatTime(item.endTime)}`;
              const event = item.event;
              const Tag = event ? "button" : "div";
              return (
                <Tag
                  key={item.id}
                  {...(event && {
                    type: "button" as const,
                    onClick: () => onEventClick(event),
                  })}
                  title={`${item.title} (${time})`}
                  className={cn(
                    "absolute flex flex-col items-start overflow-hidden rounded-md border border-background px-1.5 py-1 text-left text-white",
                    event && "transition-opacity hover:opacity-85"
                  )}
                  style={{
                    top: minutesToPixels(start, HOUR_HEIGHT),
                    height,
                    left: `${(lane / lanes) * 100}%`,
                    width: `${100 / lanes}%`,
                    backgroundColor: item.color,
                  }}
                >
                  <span className="w-full truncate text-[11px] leading-tight font-medium">
                    {item.title}
                  </span>
                  {height > 36 && (
                    <span className="text-[10px] leading-tight opacity-90">
                      {time}
                    </span>
                  )}
                  {single && height > 52 && item.block?.pdfUrl && (
                    <a
                      href={item.block.pdfUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 flex max-w-full items-center gap-1 text-[11px] underline"
                    >
                      <FileText className="size-3 shrink-0" />
                      <span className="truncate">
                        {item.block.pdfName ?? "Ver PDF"}
                      </span>
                    </a>
                  )}
                </Tag>
              );
            })}

            {isToday(col.date) && (
              <div
                className="pointer-events-none absolute inset-x-0 z-30 h-0.5 bg-primary"
                style={{
                  top: minutesToPixels(
                    now.getHours() * 60 + now.getMinutes(),
                    HOUR_HEIGHT
                  ),
                }}
              >
                <span className="absolute top-1/2 left-0 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary" />
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
