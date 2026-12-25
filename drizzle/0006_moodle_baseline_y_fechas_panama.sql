ALTER TABLE "tasks" ADD COLUMN "moodle_title" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "moodle_description" text;--> statement-breakpoint
ALTER TABLE "tasks" ADD COLUMN "moodle_due_date" timestamp with time zone;--> statement-breakpoint
UPDATE "tasks" SET "moodle_title" = "title", "moodle_description" = "description", "moodle_due_date" = "due_date" WHERE "moodle_assignment_id" IS NOT NULL;--> statement-breakpoint
-- Las fechas sin hora se guardaban como medianoche UTC (19:00 del día anterior en Panamá).
UPDATE "tasks" SET "due_date" = "due_date" + interval '28 hours 59 minutes 59 seconds' WHERE "moodle_assignment_id" IS NULL AND "due_date" AT TIME ZONE 'UTC' = date_trunc('day', "due_date" AT TIME ZONE 'UTC');--> statement-breakpoint
UPDATE "tasks" SET "start_date" = "start_date" + interval '5 hours' WHERE "start_date" AT TIME ZONE 'UTC' = date_trunc('day', "start_date" AT TIME ZONE 'UTC');--> statement-breakpoint
-- Los recordatorios se guardaban con la hora de Panamá leída como UTC.
UPDATE "tasks" SET "reminder_at" = "reminder_at" + interval '5 hours' WHERE "reminder_at" IS NOT NULL AND "reminder_sent_at" IS NULL;
