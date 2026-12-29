import type { Task, TaskSummary } from "@/types";

export function toTaskSummary(task: Task): TaskSummary {
  return {
    id: task.id,
    projectId: task.projectId,
    title: task.title,
    status: task.status,
    priority: task.priority,
    assigneeName: task.assigneeName,
    dueDate: task.dueDate,
    reminderAt: task.reminderAt,
    isArchived: task.isArchived,
    categories: task.categories,
    source: task.source,
    updatedAt: task.updatedAt,
    readOnly: task.readOnly,
  };
}
