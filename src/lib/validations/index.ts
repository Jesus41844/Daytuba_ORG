import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
});

export const registerSchema = z.object({
  displayName: z
    .string()
    .min(2, "El nombre debe tener al menos 2 caracteres")
    .max(100),
  email: z.string().email("Email inválido"),
  password: z.string().min(6, "La contraseña debe tener al menos 6 caracteres"),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "El título es requerido").max(500),
  description: z.string().max(5000).optional(),
  projectId: z.string().min(1).optional(),
  priority: z
    .enum(["low", "medium", "high", "urgent"])
    .default("medium"),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
  estimatedHours: z.number().min(0).max(1000).optional(),
  parentId: z.string().min(1).optional(),
  recurrence: z
    .enum(["daily", "weekly", "biweekly", "monthly", "yearly", "none"])
    .default("none"),
  reminderAt: z.string().optional(),
  categories: z.array(z.string()).optional(),
  assigneeId: z.string().min(1).optional(),
});

// Un campo vaciado en el formulario llega como "": significa "quitar el valor".
const clearable = (max = 500) =>
  z
    .string()
    .max(max)
    .transform((value) => value || null)
    .nullable()
    .optional();

export const updateTaskSchema = createTaskSchema.partial().extend({
  // Sin default: partial() los conserva y cada edición parcial los reiniciaría.
  priority: createTaskSchema.shape.priority.unwrap().optional(),
  recurrence: createTaskSchema.shape.recurrence.unwrap().optional(),
  description: clearable(5000),
  projectId: clearable(),
  startDate: clearable(),
  dueDate: clearable(),
  status: z.enum(["pending", "in_progress", "review", "completed", "cancelled"]).optional(),
  isArchived: z.boolean().optional(),
  actualHours: z.number().min(0).max(1000).optional(),
  categories: z.array(z.string()).optional(),
  reminderAt: clearable(),
  assigneeId: z.string().min(1).nullable().optional(),
});

export const createProjectSchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(100),
  description: z.string().max(500).optional(),
  icon: z.string().max(50).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido").optional(),
  workspaceId: z.string().min(1).nullable().optional(),
});

export const createCategorySchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(100),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido").optional(),
});

// Los usuarios se guardan en minúsculas: la invitación debe buscar igual.
const inviteEmail = z.string().trim().toLowerCase().email("Email inválido");

const projectRole = z.enum(["co_owner", "member", "viewer"]);

export const inviteMemberSchema = z.object({
  projectId: z.string().min(1),
  email: inviteEmail,
  role: projectRole.default("member"),
});

export const updateMemberRoleSchema = z.object({
  projectId: z.string().min(1),
  memberUserId: z.string().min(1),
  role: projectRole,
});

export const createCommentSchema = z.object({
  taskId: z.string().min(1),
  body: z
    .string()
    .trim()
    .min(1, "El comentario no puede estar vacío")
    .max(2000),
});

export const createWorkspaceSchema = z.object({
  name: z.string().min(1, "El nombre es requerido").max(100),
  icon: z.string().max(50).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color inválido")
    .optional(),
});

export const updateWorkspaceSchema = z.object({
  workspaceId: z.string().min(1),
  name: z.string().min(1, "El nombre es requerido").max(100).optional(),
  icon: z.string().max(50).optional(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Color inválido")
    .optional(),
});

export const inviteWorkspaceMemberSchema = z.object({
  workspaceId: z.string().min(1),
  email: inviteEmail,
  role: z.enum(["admin", "member", "viewer"]).default("member"),
});

export const updateWorkspaceMemberRoleSchema = z.object({
  workspaceId: z.string().min(1),
  memberUserId: z.string().min(1),
  role: z.enum(["admin", "member", "viewer"]),
});

const timeRange = {
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Hora inválida"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
};
const weekday = z.number().int().min(0).max(6);
const endsAfterStart = (data: { startTime: string; endTime: string }) =>
  data.startTime < data.endTime;
const endsAfterStartError = {
  message: "La hora de fin debe ser posterior a la de inicio",
  path: ["endTime"],
};

export const scheduleBlockSchema = z
  .object({
    name: z.string().trim().min(1, "El nombre es requerido").max(200),
    dayOfWeek: weekday,
    ...timeRange,
  })
  .refine(endsAfterStart, endsAfterStartError);

export const calendarEventSchema = z
  .object({
    title: z.string().trim().min(1, "El título es requerido").max(200),
    date: z.iso.date("Fecha inválida").nullable(),
    dayOfWeek: weekday.nullable(),
    ...timeRange,
  })
  .refine(endsAfterStart, endsAfterStartError)
  // Sin fecha ni día no aparecería en ninguna parte del calendario.
  .refine((data) => data.date !== null || data.dayOfWeek !== null, {
    message: "Elige una fecha",
    path: ["date"],
  });

export type ScheduleBlockInput = z.infer<typeof scheduleBlockSchema>;
export type CalendarEventInput = z.infer<typeof calendarEventSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type InviteMemberInput = z.infer<typeof inviteMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceSchema>;
export type InviteWorkspaceMemberInput = z.infer<
  typeof inviteWorkspaceMemberSchema
>;
export type UpdateWorkspaceMemberRoleInput = z.infer<
  typeof updateWorkspaceMemberRoleSchema
>;
