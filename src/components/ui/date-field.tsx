"use client";

import * as React from "react";
import { Popover } from "@base-ui/react/popover";
import { CalendarDays } from "lucide-react";
import { es } from "react-day-picker/locale";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import {
  localDateKey,
  parseDateKey,
} from "@/features/tasks/lib/calendar-utils";
import { dateKey, formatDate, parseAppDate } from "@/lib/dates";
import { cn } from "@/lib/utils";

const spanish = (date: Date, options: Intl.DateTimeFormatOptions) => {
  const text = date.toLocaleDateString("es-PA", options);
  return text[0]!.toUpperCase() + text.slice(1);
};

type DateFieldProps = {
  id?: string;
  /** Nombre del campo para lectores de pantalla. */
  label: string;
  /** `YYYY-MM-DD`, o vacío. */
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  /** Si no se puede dejar vacía, no se ofrece "Quitar". */
  required?: boolean;
  className?: string;
};

/**
 * Los campos nativos muestran la fecha en el idioma del navegador
 * (mm/dd/yyyy); este la muestra siempre como el resto de la app.
 */
export function DateField({
  id,
  label,
  value,
  onChange,
  disabled,
  required,
  className,
}: DateFieldProps) {
  const [open, setOpen] = React.useState(false);
  const popup = React.useRef<HTMLDivElement>(null);
  const instant = parseAppDate(value);
  const text = instant ? formatDate(instant) : "Elegir fecha";
  const selected = instant ? parseDateKey(value) : undefined;
  const today = dateKey();

  function pick(next: string) {
    onChange(next);
    setOpen(false);
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        id={id}
        type="button"
        disabled={disabled}
        aria-label={`${label}: ${text}`}
        className={cn(
          "flex h-10 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border/60 bg-transparent px-3 text-base whitespace-nowrap transition-colors outline-none hover:border-primary/40 focus-visible:border-primary/40 focus-visible:ring-2 focus-visible:ring-primary/20 disabled:pointer-events-none disabled:opacity-50 data-popup-open:border-primary/40 md:text-sm dark:bg-input/30",
          !instant && "text-muted-foreground",
          className
        )}
      >
        <span className="truncate">{text}</span>
        <CalendarDays className="size-4 shrink-0 text-muted-foreground" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className="isolate z-50 outline-none"
        >
          <Popover.Popup
            ref={popup}
            initialFocus={() =>
              popup.current?.querySelector<HTMLElement>(
                'td button[tabindex="0"]'
              )
            }
            aria-label={label}
            className="origin-(--transform-origin) rounded-xl bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-border/50 duration-100 outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95"
          >
            <Calendar
              mode="single"
              required
              locale={es}
              weekStartsOn={0}
              today={parseDateKey(today)}
              defaultMonth={selected ?? parseDateKey(today)}
              selected={selected}
              onSelect={(day) => pick(localDateKey(day))}
              formatters={{
                formatCaption: (month) =>
                  spanish(month, { month: "long", year: "numeric" }),
                formatWeekdayName: (day) => spanish(day, { weekday: "short" }),
              }}
              classNames={{ today: "font-semibold text-primary" }}
              className="bg-transparent [--cell-radius:9999px] [--cell-size:--spacing(9)]"
            />
            <div className="flex justify-between px-1 pb-1">
              {!required && value ? (
                <Button variant="ghost" size="sm" onClick={() => pick("")}>
                  Quitar
                </Button>
              ) : (
                <span />
              )}
              <Button variant="ghost" size="sm" onClick={() => pick(today)}>
                Hoy
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** Fecha y hora (`YYYY-MM-DDTHH:mm`); la hora aparece al elegir el día. */
export function DateTimeField({
  label,
  value,
  onChange,
  disabled,
  ...props
}: Omit<DateFieldProps, "className" | "required">) {
  const [date = "", time = "08:00"] = value ? value.split("T") : [];

  return (
    <div className="flex gap-2">
      <DateField
        {...props}
        label={label}
        value={date}
        disabled={disabled}
        onChange={(next) => onChange(next && `${next}T${time}`)}
      />
      {date && (
        <Input
          type="time"
          aria-label={`${label}: hora`}
          value={time}
          disabled={disabled}
          onChange={(e) =>
            e.target.value && onChange(`${date}T${e.target.value}`)
          }
          className="w-32 shrink-0"
        />
      )}
    </div>
  );
}
