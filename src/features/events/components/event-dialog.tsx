"use client";

import { attempt } from "@/lib/attempt";
import { useState } from "react";
import { Loader2, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/toast";
import { EVENT_COLORS, type CalendarEvent } from "../types";
import { createEvent, updateEvent, deleteEvent } from "../actions";
import { parseDateKey } from "@/features/tasks/lib/calendar-utils";
import { DAY_NAMES } from "@/features/schedule/types";

type EventDialogProps = {
  open: boolean;
  onClose: () => void;
  onSaved: (event: CalendarEvent) => void;
  onDeleted?: (id: string) => void;
  initialDate?: string;
  initialStartTime?: string;
  initialEndTime?: string;
  editingEvent?: CalendarEvent | null;
};

function getInitialValues(props: {
  editingEvent?: CalendarEvent | null;
  initialDate?: string;
  initialStartTime?: string;
  initialEndTime?: string;
}) {
  const { editingEvent, initialDate, initialStartTime, initialEndTime } = props;
  if (editingEvent) {
    return {
      title: editingEvent.title,
      date: editingEvent.date ?? "",
      dayOfWeek: editingEvent.dayOfWeek ?? 1,
      isRecurring: editingEvent.dayOfWeek !== null,
      startTime: editingEvent.startTime,
      endTime: editingEvent.endTime,
      color: editingEvent.color,
    };
  }
  return {
    title: "",
    date: initialDate ?? "",
    dayOfWeek: initialDate
      ? parseDateKey(initialDate).getDay()
      : new Date().getDay(),
    isRecurring: false,
    startTime: initialStartTime ?? "09:00",
    endTime: initialEndTime ?? "10:00",
    color: EVENT_COLORS[0],
  };
}

function EventDialogInner({
  onClose,
  onSaved,
  onDeleted,
  editingEvent,
  ...initialProps
}: EventDialogProps) {
  const isEditing = !!editingEvent;
  const init = getInitialValues({ editingEvent, ...initialProps });

  const [title, setTitle] = useState(init.title);
  const [date, setDate] = useState(init.date);
  const [dayOfWeek, setDayOfWeek] = useState<number>(init.dayOfWeek);
  const [isRecurring, setIsRecurring] = useState(init.isRecurring);
  const [startTime, setStartTime] = useState(init.startTime);
  const [endTime, setEndTime] = useState(init.endTime);
  const [color, setColor] = useState<string>(init.color);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleSave() {
    if (!title.trim()) return;
    setSaving(true);

    try {
      const payload = {
        title: title.trim(),
        startTime,
        endTime,
        color,
        date: isRecurring ? null : date || null,
        dayOfWeek: isRecurring ? dayOfWeek : null,
      };

      const result = editingEvent
        ? await attempt(updateEvent(editingEvent.id, payload))
        : await attempt(createEvent(payload));
      // Si falla, el diálogo sigue abierto para no perder lo escrito.
      if (!result.success) {
        toast.add({ title: result.error, type: "error" });
        return;
      }
      onSaved(result.data);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editingEvent) return;
    if (!window.confirm("¿Eliminar este evento?")) return;
    setDeleting(true);
    try {
      const result = await attempt(deleteEvent(editingEvent.id));
      if (!result.success) {
        toast.add({ title: result.error, type: "error" });
        return;
      }
      onDeleted?.(editingEvent.id);
      onClose();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !saving && !deleting && onClose()}
    >
      <DialogContent className="block max-w-md p-6">
        <div className="flex items-center justify-between mb-5">
          <DialogTitle className="text-lg font-semibold">
            {isEditing ? "Editar evento" : "Nuevo evento"}
          </DialogTitle>
          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form
          id="event-form"
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <div className="flex flex-col gap-2">
            <Label htmlFor="evt-title">Título</Label>
            <Input
              id="evt-title"
              placeholder="ej: Reunión de proyecto"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              autoFocus
            />
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="rounded border-border"
              />
              Repetir cada semana
            </label>
          </div>

          {isRecurring ? (
            <div className="flex flex-col gap-2">
              <Label>Día de la semana</Label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_NAMES.map((name, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={dayOfWeek === i}
                    onClick={() => setDayOfWeek(i)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      dayOfWeek === i
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border/60 text-muted-foreground hover:border-primary/40"
                    }`}
                  >
                    {name.slice(0, 3)}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <Label htmlFor="evt-date">Fecha</Label>
              <DateField
                id="evt-date"
                label="Fecha"
                required
                value={date}
                onChange={setDate}
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="evt-start">Inicio</Label>
              <Input
                id="evt-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="evt-end">Fin</Label>
              <Input
                id="evt-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Color</Label>
            <div className="flex gap-1.5">
              {EVENT_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Color ${c}`}
                  aria-pressed={color === c}
                  className={`h-6 w-6 rounded-full border-2 transition-transform ${
                    color === c
                      ? "scale-110 border-foreground"
                      : "border-transparent hover:scale-105"
                  }`}
                  style={{ backgroundColor: c }}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>
        </form>

        <div className="flex items-center justify-between mt-6 pt-4 border-t border-border/50">
          {isEditing ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              disabled={deleting || saving}
              className="text-destructive hover:text-destructive"
            >
              {deleting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                "Eliminar"
              )}
            </Button>
          ) : (
            <div />
          )}
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              type="submit"
              form="event-form"
              disabled={saving || !title.trim()}
            >
              {saving ? (
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
              ) : null}
              {isEditing ? "Guardar" : "Crear"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Se monta al abrir, así cada apertura parte de sus valores iniciales. */
export function EventDialog(props: EventDialogProps) {
  if (!props.open) return null;
  return <EventDialogInner {...props} />;
}
