# Daytuba Tasks

[![tests](https://github.com/Jesus41844/Daytuba_ORG/actions/workflows/tests.yml/badge.svg)](https://github.com/Jesus41844/Daytuba_ORG/actions/workflows/tests.yml)
[![licencia](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

Plataforma de gestión de tareas para estudiantes UTP, construida con Next.js 16, PostgreSQL y shadcn/ui. Stack 100% self-hosted en Docker.

## Stack

| Capa | Tecnología |
|------|------------|
| Frontend | Next.js 16.3.1 (App Router, Turbopack), React 19, TypeScript |
| UI | shadcn/ui (Base UI), Tailwind CSS 4, Lucide Icons |
| State | React hooks, `useSyncExternalStore` (dark mode) |
| Validación | Zod 4.4.3, react-hook-form |
| Base de datos | PostgreSQL 17 + Drizzle ORM |
| Auth | Sesiones propias (bcrypt + cookie httpOnly) |
| Archivos | Vercel Blob (`/api/blob-upload` emite el presigned URL) |
| Deploy | Vercel + Postgres gestionado, o Docker Compose (web + postgres + cron) |

## Características

- **Autenticación** — Email/password con bcrypt, sesiones en BD con cookie httpOnly (caduca tras 7 días sin uso)
- **Tareas** — CRUD completo, estados (pending/in-progress/completed/cancelled), prioridades, fechas, horas estimadas
- **Proyectos** — Organizar tareas en grupos, colorear, reordenar, editar/eliminar inline
- **Categorías** — Labels multi-selección para filtrar tareas, gestión inline (crear/editar/eliminar con color)
- **Inbox** — Vista de todas las tareas pendientes
- **Dashboard** — Resumen: vencidas, completadas esta semana, para hoy
- **Horario** — Bloques semanales + importación desde PDF
- **Moodle sync** — Sincroniza cursos y entregas de eCampus/Campus Virtual/Virtual UTP (credenciales cifradas AES-256-GCM). Automático por cron, con aviso cuando una tarea ya importada cambia de fecha o título
- **Espacios de trabajo** — Workspaces con roles (admin/member/viewer), proyectos y tareas compartidas, además del espacio personal
- **Notificaciones** — In-app (campana) + Web Push (VAPID) + recordatorios por cron; badge con pendientes en el ícono de la PWA
- **Offline** — Los cambios de estado hechos sin conexión se encolan en IndexedDB y se sincronizan al volver la conexión, detectando conflictos de versión
- **Adjuntos PDF** — Subida/borrado por tarea y bloque, con presigned URL de Vercel Blob
- **Dark mode** — Light / Dark / System, anti-flash al cargar, persistencia localStorage
- **Sidebar redimensionable** — Drag handle, colapsa a icono hamburguesa, ancho persistido
- **Mobile** — Sheet drawer responsive + barra superior con hamburguesa
- **404 / Error boundaries** — Páginas personalizadas para errores y rutas inexistentes

## Estructura del proyecto

```
src/
├── app/
│   ├── (auth)/          # Login, register (layout con branding)
│   ├── (app)/           # Dashboard protegido (layout con sidebar)
│   │   └── dashboard/   # tasks, projects, categories, inbox, calendar, schedule, settings
│   ├── api/
│   │   ├── blob-upload/ # Presigned URL de Vercel Blob (valida sesión)
│   │   ├── cron/        # reminders + moodle-sync (auth con CRON_SECRET)
│   │   └── push/        # Alta/baja de suscripciones Web Push
│   └── layout.tsx       # Root (ThemeProvider + anti-flash script)
├── db/
│   ├── schema.ts        # Esquema Drizzle (15 tablas)
│   ├── mappers.ts       # Filas → tipos de dominio
│   └── index.ts         # Pool pg + cliente Drizzle
├── features/
│   ├── auth/            # Login, register, sesión, perfil, password
│   ├── tasks/           # CRUD + calendario + kanban + horario
│   ├── projects/        # CRUD
│   ├── categories/      # CRUD
│   ├── events/          # Eventos de calendario
│   ├── schedule/        # Bloques de horario
│   ├── files/           # Adjuntos PDF
│   ├── moodle/          # Sync Moodle (cliente, parser, crypto, sync)
│   ├── workspaces/      # Espacios con roles y miembros
│   ├── collaboration/   # Compartir proyectos (project_members)
│   ├── comments/        # Comentarios en tareas
│   ├── notifications/   # Campana in-app, preferencias, push
│   └── inbox/           # Query + lista
├── lib/
│   ├── auth/session.ts  # getSession / requireSession / createSession
│   ├── access.ts        # Permisos: proyecto / workspace / tarea
│   ├── errors.ts        # AppError, ConflictError, ActionResult<T>
│   ├── offline-queue.ts # Cola IndexedDB + flush con chequeo de versión
│   ├── reminder-service.ts / moodle-cron-service.ts  # Barridos de cron
│   ├── validations/     # Schemas Zod
│   └── utils.ts         # cn()
├── types/               # Task, Project, Category, etc.
└── proxy.ts             # Session cookie → login redirect
drizzle/                 # Migraciones SQL generadas
public/sw.js             # Service worker (precache, push, background sync)
scripts/                 # Migraciones one-off + crontab del sidecar
docker-compose.yml       # Producción: web + postgres + cron
docker-compose.dev.yml   # Desarrollo: solo postgres
Dockerfile               # Build multi-stage (output standalone)
```

## Modelo de datos

PostgreSQL (15 tablas) con foreign keys y ownership por `user_id`:

```
users(id, email UNIQUE, display_name, photo_url, password_hash, role)
sessions(id = sha256(token), user_id FK, expires_at)
projects(id, user_id FK, workspace_id FK SET NULL, name, sort_order, moodle_*)
categories(id, user_id FK, name UNIQUE(user), color)
tasks(id, user_id FK, project_id FK SET NULL, parent_id, assignee_id FK, status,
      priority, due_date, categories text[], pdf_url/pdf_name, moodle_*,
      reminder_at/reminder_sent_at, ...)
calendar_events(id, user_id FK, date/dia_semana, start/end_time)
schedule_blocks(id, user_id FK, day_of_week, start/end_time, pdf_url)
moodle_credentials(id, user_id FK, platform UNIQUE(user), password cifrado AES-256-GCM)

-- Colaboración
workspaces(id, name, color, created_by FK SET NULL)
workspace_members(PK workspace_id + user_id, role admin|member|viewer, invited_by)
project_members(PK project_id + user_id, role editor|viewer, invited_by)
task_comments(id, task_id FK, user_id FK, body)

-- Notificaciones
notifications(id, user_id FK, type, title, body, url, actor_id FK SET NULL, read_at)
notification_preferences(id, user_id FK UNIQUE, reminder_push, reminder_email)
push_subscriptions(id, user_id FK, endpoint UNIQUE, p256dh, auth)
```

`projects.workspace_id` en NULL = espacio personal.

## Variables de entorno

Copiar `.env.example` a `.env.local` y completar; cada variable está explicada
ahí. Para desarrollar basta con `DATABASE_URL` (ya viene la local) y
`MOODLE_ENCRYPTION_KEY`; el resto activa funciones opcionales (archivos, push,
correo, cron).

## Desarrollo

Desarrollo usa **siempre una base propia**, nunca la de producción: el Postgres
de `docker-compose.dev.yml` (puerto 5433) o un segundo proyecto de Supabase
solo para desarrollo. No uses `vercel env pull` para desarrollar: trae las
variables de producción. Si ya lo hiciste, revisa el `DATABASE_URL` de tu
`.env.local`.

```bash
# Instalar dependencias
npm install

# Base local: postgres://utp:utp@localhost:5433/utp_tasks
docker compose -f docker-compose.dev.yml up -d

# Aplicar migraciones (a la base de DATABASE_URL)
npm run db:migrate

# Servidor de desarrollo (Turbopack)
npm run dev

# Regenerar esquema tras editar src/db/schema.ts
npm run db:generate
```

## Producción (Vercel + Supabase)

- La app usa el transaction pooler (`:6543`, con `sslmode=require`); se
  configura en las variables del proyecto en Vercel.
- Las migraciones usan el session pooler (`:5432`) o la conexión directa: el
  transaction pooler no soporta lo que necesita drizzle-kit.
- Las migraciones a producción se aplican a mano y a propósito: primero copia de
  seguridad, luego la cadena de producción solo para ese comando (sin guardarla
  en `.env.local`).

```bash
pg_dump "<cadena de producción :5432>" > backup-$(date +%F).sql
DATABASE_URL="<cadena de producción :5432>" npm run db:migrate
```

## Producción (Docker)

```bash
# Configurar entorno (POSTGRES_PASSWORD y MOODLE_ENCRYPTION_KEY obligatorias)
cp .env.example .env && $EDITOR .env

# Primera vez: aplicar migraciones (sin exponer el puerto de la BD)
docker compose up -d db
cat drizzle/*.sql | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U utp -d utp_tasks

# Construir y levantar todo
docker compose up -d --build

# Backup de la base de datos
docker compose exec db pg_dump -U utp utp_tasks > backup.sql
```

El compose levanta además el sidecar `cron` (imagen `busybox`, script
`scripts/cron-jobs.sh`), que actúa como crontab para dos barridos diarios,
ambos autenticados con `CRON_SECRET`:

- `/api/cron/reminders` (`REMINDERS_CRON_SCHEDULE`, default 09:00 Panamá) —
  recordatorios vencidos. Mientras la app está abierta también se entregan al
  instante vía el polling del cliente; el cron cubre a los usuarios inactivos.
- `/api/cron/moodle-sync` (`MOODLE_SYNC_CRON_SCHEDULE`, default 06:00 Panamá) —
  sincroniza Moodle para **todas** las credenciales guardadas (con espera
  aleatoria entre logins) y notifica cuando una tarea ya importada cambia de
  fecha o de título.

En Vercel los mismos endpoints se disparan por `vercel.json` (`crons`). Ojo:
el plan Hobby limita la frecuencia de los cron jobs a una vez al día.

La app corre como usuario no-root, escucha en el puerto 3000 (`HOSTNAME=0.0.0.0`) y usa output standalone (~150 MB). Para HTTPS, poner un reverse proxy (Caddy/nginx/Traefik) delante del puerto 3000.

## Licencia

Proyecto privado — Daytuba.

## MCP (Claude, Codex)

`POST /api/mcp` expone tareas, proyectos y agenda con los permisos del usuario.
La clave se crea en Configuración → "Conectar con Claude o Codex" y viaja en
`Authorization: Bearer`. Con clave de solo lectura, las herramientas de escritura
no existen. A propósito no se puede borrar, invitar ni asignar a otros: el texto
de Moodle o de otros miembros podría traer instrucciones maliciosas.
