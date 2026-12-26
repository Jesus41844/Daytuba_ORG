import type { Task } from "@/types";

export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y!, m! - 1, d!);
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function isToday(date: Date): boolean {
  return isSameDay(date, new Date());
}

export function getWeekDates(date: Date): Date[] {
  const start = new Date(date);
  start.setDate(start.getDate() - start.getDay());
  const dates: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    dates.push(d);
  }
  return dates;
}

/** Suma meses sin saltarse ninguno: 31 ene + 1 mes = 28 feb, no 3 mar. */
export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setDate(1);
  next.setMonth(next.getMonth() + months);
  const lastDay = new Date(
    next.getFullYear(),
    next.getMonth() + 1,
    0
  ).getDate();
  next.setDate(Math.min(date.getDate(), lastDay));
  return next;
}

/** Reparte en columnas los bloques que coinciden, para que ninguno tape a otro. */
export function layoutLanes<T extends { startTime: string; endTime: string }>(
  items: T[]
): { item: T; lane: number; lanes: number }[] {
  const result: { item: T; lane: number; lanes: number }[] = [];
  let group: { item: T; lane: number; lanes: number }[] = [];
  let laneEnds: string[] = [];

  function closeGroup() {
    for (const entry of group) entry.lanes = laneEnds.length;
    result.push(...group);
    group = [];
    laneEnds = [];
  }

  for (const item of [...items].sort((a, b) =>
    a.startTime.localeCompare(b.startTime)
  )) {
    if (laneEnds.every((end) => end <= item.startTime)) closeGroup();
    const free = laneEnds.findIndex((end) => end <= item.startTime);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = item.endTime;
    group.push({ item, lane, lanes: 1 });
  }
  closeGroup();
  return result;
}

export function formatTime(time: string): string {
  const [hours, minutes] = time.split(":");
  const h = parseInt(hours ?? "0", 10);
  const ampm = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${h12}:${minutes} ${ampm}`;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToPixels(minutes: number, hourHeight: number): number {
  return (minutes / 60) * hourHeight;
}

export const PRIORITY_ORDER: Record<Task["priority"], number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

export const HOUR_HEIGHT = 80;

export const HOURS = Array.from({ length: 24 }, (_, i) => i);
