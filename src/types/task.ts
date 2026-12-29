export type TaskStatus =
  | "pending"
  | "in_progress"
  | "review"
  | "completed"
  | "cancelled";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskRecurrence =
  | "daily"
  | "weekly"
  | "biweekly"
  | "monthly"
  | "yearly"
  | null;

export type TaskSource = "manual" | "moodle";
export type MoodlePlatform = "ecampus" | "campusvirtual" | "virtualutp";

export type ProjectMemberRole = "co_owner" | "member" | "viewer";
export type ProjectRole = "owner" | ProjectMemberRole;
export type ApprovalAction =
  | "invite"
  | "member_role"
  | "member_remove"
  | "project_update"
  | "project_delete";
// "pending": la solicitud espera la aprobación del owner.
export type ManageResult = { status: "done" | "pending" };
export type WorkspaceRole = "admin" | "member" | "viewer";

export interface Task {
  id: string;
  userId: string;
  projectId: string | null;
  parentId: string | null;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  createdById: string;
  createdByName: string;
  assigneeId: string | null;
  assigneeName: string;
  startDate: string | null;
  dueDate: string | null;
  estimatedHours: number | null;
  actualHours: number | null;
  completedAt: string | null;
  recurrence: TaskRecurrence;
  isArchived: boolean;
  sortOrder: number;
  categories: string[];
  pdfUrl: string | null;
  pdfName: string | null;
  source: TaskSource;
  /** Solo en listados: está en un proyecto donde el usuario es lector. */
  readOnly?: boolean;
  moodlePlatform: MoodlePlatform | null;
  moodleCourseId: string | null;
  moodleAssignmentId: string | null;
  moodleUrl: string | null;
  reminderAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Lo que las listas mandan al navegador; un Task completo también vale.
export type TaskSummary = Pick<
  Task,
  | "id"
  | "projectId"
  | "title"
  | "status"
  | "priority"
  | "assigneeName"
  | "dueDate"
  | "reminderAt"
  | "isArchived"
  | "categories"
  | "source"
  | "updatedAt"
  | "readOnly"
>;

export interface Project {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  icon: string;
  color: string;
  sortOrder: number;
  isDefault: boolean;
  moodleCourseId: string | null;
  moodlePlatform: MoodlePlatform | null;
  moodleUrl: string | null;
  workspaceId: string | null;
  createdAt: string;
  updatedAt: string;
  readOnly?: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  icon: string;
  color: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceMember {
  workspaceId: string;
  userId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  joinedAt: Date;
  isCurrentUser?: boolean;
}

export interface Category {
  id: string;
  userId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface TaskComment {
  id: string;
  taskId: string;
  userId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | "invite"
  | "approval"
  | "comment"
  | "assignment"
  | "reminder"
  | "info";

export interface AppNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  url: string;
  actorId: string | null;
  actorName: string;
  readAt: string | null;
  createdAt: string;
}
