// Panamá está en UTC-5 todo el año (sin horario de verano), así que un
// desfase fijo basta. El servidor corre en UTC: nada de fechas debe depender
// de su zona horaria.
const TIME_ZONE = "America/Panama";
const OFFSET = "-05:00";
const OFFSET_MS = 5 * 60 * 60 * 1000;

/**
 * Convierte lo que envían los inputs a un instante. Una fecha sin hora es
 * medianoche en Panamá, o las 23:59:59 con `endOfDay` (vencimientos).
 */
export function parseAppDate(
  value: string | null | undefined,
  { endOfDay = false }: { endOfDay?: boolean } = {}
): Date | null {
  if (!value) return null;
  let iso = value;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    iso = `${value}T${endOfDay ? "23:59:59" : "00:00:00"}${OFFSET}`;
  } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    iso = `${value}${OFFSET}`;
  }
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** `YYYY-MM-DDTHH:mm` en Panamá, para inputs datetime-local. */
export function dateTimeKey(value: string | Date): string {
  return new Date(new Date(value).getTime() - OFFSET_MS)
    .toISOString()
    .slice(0, 16);
}

/** `YYYY-MM-DD` en Panamá; sin argumento, hoy. */
export function dateKey(value: string | Date = new Date()): string {
  return dateTimeKey(value).slice(0, 10);
}

/** Lunes 00:00 de Panamá de la semana actual. */
export function startOfAppWeek(now: Date = new Date()): Date {
  const day = new Date(`${dateKey(now)}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return new Date(day.getTime() + OFFSET_MS);
}

export function formatDate(
  value: string | Date,
  options: Intl.DateTimeFormatOptions = {
    day: "numeric",
    month: "short",
    year: "numeric",
  }
): string {
  return new Intl.DateTimeFormat("es-PA", {
    ...options,
    timeZone: TIME_ZONE,
  }).format(new Date(value));
}

/** "Hoy", "Mañana", "Ayer" o la fecha, con año solo si no es el actual. */
export function formatDueDate(
  value: string | Date,
  now: Date = new Date()
): string {
  const day = dateKey(value);
  const today = dateKey(now);
  const days = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000);
  if (days === 0) return "Hoy";
  if (days === 1) return "Mañana";
  if (days === -1) return "Ayer";
  return formatDate(value, {
    day: "numeric",
    month: "short",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

export function timeAgo(value: string): string {
  const diff = Date.now() - new Date(value).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "ahora";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} d`;
  return formatDate(value, { day: "numeric", month: "short" });
}
