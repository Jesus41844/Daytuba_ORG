import { describe, expect, it } from "vitest";

import { dateKey, dateTimeKey, parseAppDate, startOfAppWeek } from "@/lib/dates";
import { formatReminderDate } from "@/lib/reminders";

describe("fechas en hora de Panamá", () => {
  it("un vencimiento sin hora vence al final de ese día y conserva la fecha", () => {
    const due = parseAppDate("2026-10-05", { endOfDay: true })!;
    expect(due.toISOString()).toBe("2026-10-06T04:59:59.000Z");
    expect(dateKey(due)).toBe("2026-10-05");
  });

  it("un recordatorio a las 15:00 es a las 15:00 de Panamá, ida y vuelta", () => {
    const reminder = parseAppDate("2026-10-05T15:00")!;
    expect(reminder.toISOString()).toBe("2026-10-05T20:00:00.000Z");
    expect(dateTimeKey(reminder)).toBe("2026-10-05T15:00");
  });

  it("respeta un instante completo y descarta lo vacío o inválido", () => {
    expect(parseAppDate("2026-10-06T04:59:00.000Z")!.getTime()).toBe(
      Date.UTC(2026, 9, 6, 4, 59)
    );
    expect(parseAppDate("")).toBeNull();
    expect(parseAppDate(null)).toBeNull();
    expect(parseAppDate("no-fecha")).toBeNull();
  });

  it("el domingo por la noche sigue siendo la misma semana", () => {
    // Domingo 11 oct 22:00 en Panamá = lunes 12 03:00 UTC
    expect(startOfAppWeek(new Date("2026-10-12T03:00:00Z")).toISOString()).toBe(
      "2026-10-05T05:00:00.000Z"
    );
  });

  it("el aviso de una entrega de las 23:59 muestra el día correcto", () => {
    expect(formatReminderDate(new Date("2026-10-06T04:59:00Z"))).toMatch(
      /^5 .*11:59/
    );
  });
});
