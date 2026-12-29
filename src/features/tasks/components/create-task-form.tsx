"use client";

import { attempt } from "@/lib/attempt";
import { categoryStyle } from "@/features/categories/lib/category-style";
import { useState, useRef, useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, X, Upload, FileText } from "lucide-react";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { DateField, DateTimeField } from "@/components/ui/date-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Project, Task, Category } from "@/types";
import { createTaskSchema, type CreateTaskInput } from "@/lib/validations";
import { createTask } from "../actions";
import { getAssignableUsers, type AssignableUser } from "../queries";
import { uploadPdfToBlob } from "@/lib/blob-client";
import { taskPdfPathname } from "@/lib/blob-paths";
import { confirmTaskPdfUpload } from "@/features/files/actions";

type CreateTaskFormProps = {
  projects: Project[];
  categories: Category[];
  assignees?: AssignableUser[];
  defaultProjectId?: string;
  onCreated?: (task: Task) => void;
  onCancel?: () => void;
};

const PRIORITY_ITEMS = [
  { value: "low", label: "Baja" },
  { value: "medium", label: "Media" },
  { value: "high", label: "Alta" },
  { value: "urgent", label: "Urgente" },
];

export function CreateTaskForm({
  projects,
  categories,
  assignees: initialAssignees = [],
  defaultProjectId,
  onCreated,
  onCancel,
}: CreateTaskFormProps) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [assignees, setAssignees] =
    useState<AssignableUser[]>(initialAssignees);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<z.input<typeof createTaskSchema>>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: "",
      projectId: defaultProjectId,
      priority: "medium",
      recurrence: "none",
      reminderAt: "",
    },
  });

  const watchedPriority = useWatch({ control: form.control, name: "priority" });
  const watchedProjectId = useWatch({
    control: form.control,
    name: "projectId",
  });
  const watchedAssigneeId = useWatch({
    control: form.control,
    name: "assigneeId",
  });

  const didMount = useRef(false);
  useEffect(() => {
    if (!didMount.current) {
      didMount.current = true;
      return;
    }
    let cancelled = false;
    getAssignableUsers(watchedProjectId || null)
      .then((users) => {
        if (cancelled) return;
        setAssignees(users);
        const current = form.getValues("assigneeId");
        if (current && !users.some((user) => user.id === current)) {
          form.setValue("assigneeId", undefined);
        }
      })
      .catch(() => {
        if (!cancelled) setAssignees(initialAssignees);
      });
    return () => {
      cancelled = true;
    };
  }, [watchedProjectId, initialAssignees, form]);

  const projectItems = [
    { value: "", label: "Sin proyecto" },
    ...projects
      .filter((project) => !project.readOnly)
      .map((project) => ({ value: project.id, label: project.name })),
  ];

  const selectedProjectLabel =
    projectItems.find((p) => p.value === (watchedProjectId ?? ""))?.label ??
    "Sin proyecto";

  const assigneeItems = [
    { value: "", label: "Sin asignar" },
    ...assignees.map((user) => ({
      value: user.id,
      label: user.displayName || user.email,
    })),
  ];

  const selectedAssigneeLabel =
    assigneeItems.find((a) => a.value === (watchedAssigneeId ?? ""))?.label ??
    "Sin asignar";

  function toggleCategory(categoryId: string) {
    setSelectedCategories((prev) =>
      prev.includes(categoryId)
        ? prev.filter((id) => id !== categoryId)
        : [...prev, categoryId]
    );
  }

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      if (file.type !== "application/pdf") {
        setError("Solo se permiten archivos PDF");
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        setError("El archivo no puede superar 10MB");
        return;
      }
      setSelectedFile(file);
      setError(null);
    }
  }

  async function onSubmit(data: z.input<typeof createTaskSchema>) {
    setError(null);

    const payload: CreateTaskInput = {
      title: data.title.trim(),
      priority: data.priority ?? "medium",
      recurrence: data.recurrence ?? "none",
      projectId: data.projectId || undefined,
      assigneeId: data.assigneeId || undefined,
      description: data.description,
      startDate: data.startDate,
      dueDate: data.dueDate || undefined,
      reminderAt: data.reminderAt || undefined,
      ...(selectedCategories.length > 0 && { categories: selectedCategories }),
    };

    setIsSubmitting(true);
    try {
      const result = await attempt(createTask(payload));
      if (!result.success) {
        setError(result.error);
        return;
      }

      if (selectedFile) {
        const taskId = result.data.id;
        const uploadResult = await uploadPdfToBlob({
          file: selectedFile,
          pathname: taskPdfPathname(taskId, selectedFile.name),
          clientPayload: JSON.stringify({ kind: "task", id: taskId }),
          confirm: (url, name) => confirmTaskPdfUpload(taskId, url, name),
        });
        if (!uploadResult.success) {
          toast.add({
            type: "error",
            title: "La tarea se creó, pero el PDF no se subió",
            description: uploadResult.error,
          });
        }
      }

      toast.add({ type: "success", title: "Tarea creada" });
      form.reset();
      setSelectedCategories([]);
      setSelectedFile(null);
      onCreated?.(result.data);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="flex flex-col gap-3"
        >
          <div className="flex items-center gap-2">
            <Input
              placeholder="Título de la tarea"
              aria-label="Título de la tarea"
              autoFocus
              {...form.register("title")}
            />
            {onCancel && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={onCancel}
                aria-label="Cancelar"
              >
                <X className="size-4" />
              </Button>
            )}
          </div>
          {form.formState.errors.title && (
            <p className="text-xs text-destructive">
              {form.formState.errors.title.message}
            </p>
          )}

          <div className="grid gap-2 sm:grid-cols-3">
            <Select
              items={PRIORITY_ITEMS}
              value={watchedPriority ?? "medium"}
              onValueChange={(value) =>
                form.setValue("priority", value as CreateTaskInput["priority"])
              }
            >
              <SelectTrigger className="w-full" aria-label="Prioridad">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PRIORITY_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={projectItems}
              value={watchedProjectId ?? ""}
              onValueChange={(value) =>
                form.setValue("projectId", value || undefined)
              }
            >
              <SelectTrigger className="w-full" aria-label="Proyecto">
                <SelectValue>{selectedProjectLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {projectItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              items={assigneeItems}
              value={watchedAssigneeId ?? ""}
              onValueChange={(value) =>
                form.setValue("assigneeId", value || undefined)
              }
            >
              <SelectTrigger className="w-full" aria-label="Asignado a">
                <SelectValue>{selectedAssigneeLabel}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {assigneeItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="new-task-due">Vence</Label>
              <Controller
                control={form.control}
                name="dueDate"
                render={({ field }) => (
                  <DateField
                    id="new-task-due"
                    label="Vence"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-task-reminder">Recordatorio (opcional)</Label>
              <Controller
                control={form.control}
                name="reminderAt"
                render={({ field }) => (
                  <DateTimeField
                    id="new-task-reminder"
                    label="Recordatorio"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                  />
                )}
              />
            </div>
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {categories.map((category) => (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={selectedCategories.includes(category.id)}
                  onClick={() => toggleCategory(category.id)}
                  className="inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors"
                  style={
                    selectedCategories.includes(category.id)
                      ? categoryStyle(category.color)
                      : undefined
                  }
                >
                  {category.name}
                </button>
              ))}
            </div>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf"
            className="hidden"
            onChange={handleFileSelect}
          />

          {selectedFile ? (
            <div className="flex items-center gap-2 rounded-xl border border-border/60 p-3">
              <FileText className="h-4 w-4 text-primary" />
              <span className="flex-1 truncate text-sm font-medium">
                {selectedFile.name}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Quitar el PDF"
                onClick={() => setSelectedFile(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button
              type="button"
              variant="outline"
              className="w-full justify-start gap-2 rounded-xl border-dashed"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Adjuntar PDF
            </Button>
          )}

          {error && <p className="text-xs text-destructive">{error}</p>}

          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              Crear tarea
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
