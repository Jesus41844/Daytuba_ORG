import { describe, expect, it } from "vitest";

import { addMonths, layoutLanes } from "@/features/tasks/lib/calendar-utils";
import { calendarEventSchema, scheduleBlockSchema } from "@/lib/validations";

describe("addMonths", () => {
  it("no se salta un mes desde el día 31", () => {
    expect(addMonths(new Date(2027, 0, 31), 1)).toEqual(new Date(2027, 1, 28));
    expect(addMonths(new Date(2027, 2, 31), -1)).toEqual(new Date(2027, 1, 28));
    expect(addMonths(new Date(2026, 11, 15), 1)).toEqual(new Date(2027, 0, 15));
  });
});

describe("layoutLanes", () => {
  const item = (startTime: string, endTime: string) => ({ startTime, endTime });

  it("pone lado a lado lo que coincide y a lo ancho lo que no", () => {
    const lanes = layoutLanes([
      item("10:00", "11:00"),
      item("08:00", "10:00"),
      item("09:00", "10:30"),
      item("13:00", "14:00"),
    ]).map(({ item, lane, lanes }) => [item.startTime, lane, lanes]);

    expect(lanes).toEqual([
      ["08:00", 0, 2],
      ["09:00", 1, 2],
      ["10:00", 0, 2],
      ["13:00", 0, 1],
    ]);
  });
});

describe("eventos y bloques", () => {
  const times = { startTime: "08:00", endTime: "09:00", color: "#0b57d0" };
  const event = { title: "Reunión", date: "2026-12-26", dayOfWeek: null };

  it("rechaza lo que termina antes de empezar", () => {
    const bad = { ...times, endTime: "07:00" };
    const block = { name: "Cálculo", dayOfWeek: 1 };
    expect(scheduleBlockSchema.safeParse({ ...block, ...times }).success).toBe(true);
    expect(scheduleBlockSchema.safeParse({ ...block, ...bad }).success).toBe(false);
    expect(calendarEventSchema.safeParse({ ...event, ...times }).success).toBe(true);
    expect(calendarEventSchema.safeParse({ ...event, ...bad }).success).toBe(false);
  });

  it("rechaza un evento sin fecha ni día, que no se vería en ningún sitio", () => {
    const result = calendarEventSchema.safeParse({ ...event, ...times, date: null });
    expect(result.error?.issues[0]?.message).toBe("Elige una fecha");
  });
});
