# Architecture

AI meeting notetaker. A bot joins the user's calendar meetings, records them, and the app serves playback, an AI summary, action items and a Q&A assistant over the meeting notes and transcript.

## System

```
web (Vite SPA) ──/api──▶ server (Express) ──▶ Postgres + pgvector ◀── worker (Express + cron)
                          │  ▲                                          │
                 Google Calendar  MeetingBaas webhooks          MeetingBaas API, R2, LLM
```

| App           | Role                                                                   | Entry           |
| ------------- | ---------------------------------------------------------------------- | --------------- |
| `apps/web`    | SPA: landing, meetings list, playback, live companion, share, Q&A chat | `src/main.tsx`  |
| `apps/server` | REST `/api/v1`, Better Auth `/api/auth`, webhooks `/api/webhooks`      | `src/server.ts` |
| `apps/worker` | Cron ticks: dispatch, reconcile, import, AI processing                 | `src/server.ts` |

## Stack

| Layer    | Choice                                                                                       |
| -------- | -------------------------------------------------------------------------------------------- |
| Monorepo | pnpm 11 workspaces + catalog, Turborepo, Node ≥ 22, ESM, TypeScript 6                        |
| Web      | React 19 (Compiler), Vite 8, TanStack Router + Query, Tailwind 4, shadcn on `@base-ui/react` |
| API      | Express 5, Zod 4, Better Auth 1.7 (Prisma adapter)                                           |
| Data     | Postgres (Neon) + pgvector, Prisma 7 (`PrismaPg` adapter)                                    |
| Storage  | Cloudflare R2 via `@aws-sdk/client-s3` + presigner                                           |
| Capture  | MeetingBaas v2 Bot API (`@meeting-baas/sdk`), Deepgram transcription, Svix webhooks          |
| AI       | Vercel AI SDK 7: Workers AI (prod), LM Studio (dev), 1024-d embeddings                       |
| Tracing  | Langfuse Cloud over OpenTelemetry ([ADR 0022](decisions/0022-llm-tracing-langfuse.md))       |
| Tooling  | oxlint (type-aware), oxfmt                                                                   |

## Packages

Dependency direction (never import `apps/*` from `packages/*`):

```
shared-validations → shared-utils → api-contract → api-client → web
ui-web → web
db, ai, r2, meeting-dispatch, env → server, worker
```

| Package                 | Owns                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `shared-validations`    | Domain Zod schemas: meeting entities, statuses, MeetingBaas payloads, assistant tools  |
| `shared-utils`          | Status mapping (`getMeetingUiStatus`), transcript parsing, dates, constants            |
| `api-contract`          | Request/response Zod schemas per endpoint                                              |
| `api-client`            | Axios fetchers + TanStack Query options/hooks (incl. polling intervals)                |
| `ui-web`                | UI primitives + `globals.css` theme tokens                                             |
| `database` (`@repo/db`) | Prisma schema, migrations, client singleton                                            |
| `meeting-dispatch`      | `createBot` + leased dispatch claim ([ADR 0010](decisions/0010-bot-dispatch-lease.md)) |
| `ai`                    | Models, sections / notes / summary / assistant agents, embeddings, Langfuse tracing    |
| `r2`                    | R2 client, upload-from-URL, presigned GET                                              |
| `env`                   | `unsafeValidateEnv`, `NODE_ENV` helpers, shared Langfuse env                           |

## Meeting lifecycle

State lives on `Meeting` (`baasStatus` + `processingStatus`); there is no job queue ([ADR 0004](decisions/0004-postgres-as-queue.md)).

1. **Sync**: Google watch ping / Sync now / page load → `services/google-calendar` upserts meetings that have a meeting URL (2-day window). Events gone from Google are soft deleted (`deletedAt`), and every meeting read filters them out ([ADR 0011](decisions/0011-meeting-soft-delete.md)).
2. **Dispatch**: worker `dispatch-bot` (every 60s) → `meeting-dispatch` calls `createBot` from start − 2 min until the meeting ends. Manual: `POST /meetings/:id/capture`. A failed join is only retried by the user.
3. **Status**: MeetingBaas `bot.status_change` webhook → `baasStatus`, forward only (`joining` → `in_waiting_room` → `in_call_recording` → `transcribing` → `completed` | `failed`). Worker `reconcile-bot-status` (every 10 min) polls quiet bots as a fallback and closes stale ones.
4. **Completed**: `bot.completed` stores signed URLs + participants → `processingStatus: importing`.
5. **Import**: worker `import-meeting-artifacts` (every 15s) streams to R2 (`meetings/<id>/…`) → `pending`.
6. **Process**: worker `process-pending-meetings` (every 30s) → chat, transcript turns, sections with their notes (summary, action items, decisions, open questions), section embeddings, summary from the section notes → `ready`. A transcript under 50 words fails here ([ADR 0014](decisions/0014-transcript-turns.md)). Sections: [ADR 0015](decisions/0015-transcript-sections.md), [ADR 0016](decisions/0016-transcript-section-notes.md). Section embeddings and summary: [ADR 0017](decisions/0017-section-embeddings-and-notes-summary.md).
7. **Read**: presigned playback URL (1 h), recording duration from the last transcript turn, transcript, share via `shareSlug`, Q&A assistant with five tools over section summaries (`<=>` on `MeetingSection.embedding`), turns (full-text search), the summary and the notes ([ADR 0018](decisions/0018-meeting-assistant-tools.md)). The detail and share endpoints return sections, decisions, open questions and action item owners, and the chat cites the meetings its tools read ([ADR 0021](decisions/0021-meeting-notes-in-the-web-app.md)). Ask Fathom messages and summary recreations share a limit of 7 per user per UTC day ([ADR 0030](decisions/0030-ai-daily-request-limit.md)).

Every transition is a single conditional write, MeetingBaas events only touch their own bot's meeting, and import and processing retry with backoff up to 7 attempts, keeping the last reason in `processingError` ([ADR 0013](decisions/0013-meeting-state-machine.md)).

The UI phase is derived only through `getMeetingUiStatus` in `@repo/shared-utils/meeting`. The web app polls `/meetings/*` with `refetchInterval` and never calls MeetingBaas directly.

## Data model

`packages/database/prisma/schema.prisma`: Better Auth tables (`user`, `session`, `account`, `verification`), `CalendarWatch`, `Meeting`, `MeetingParticipant`, `MeetingChatMessage`, `Highlight`, `ScratchpadEntry`, `ActionItem`, `TranscriptTurn`, `MeetingSection` (`embedding` is `Unsupported("vector")`, raw SQL only), `MeetingDecision`, `MeetingOpenQuestion`, `AiDailyUsage` (Fathom AI requests per user and UTC day, [ADR 0030](decisions/0030-ai-daily-request-limit.md)). Retired chunk data was dropped ([ADR 0019](decisions/0019-drop-retired-pipeline-data.md)).

## Web routes

`apps/web/src/routes/`: `/` landing, `/login`, `/privacy`, `/terms`, `/share/$shareSlug` (public). Behind `_authenticated`: `/meetings/{upcoming,live,my-calls}`, `/meetings/$meetingId` (live view while recording, otherwise Summary / Notes / Transcript; `?t=<seconds>` cues the player, [ADR 0021](decisions/0021-meeting-notes-in-the-web-app.md)).

## Runtime & deploy

- Local: `pnpm dev` (web + server; Vite proxies `/api` → `:3000`). Worker: `pnpm --filter worker dev`.
- Env: validated per app in `src/env.ts`; every var must also be listed in `turbo.json` `globalEnv`.
- Server / worker: Docker (`apps/*/Dockerfile`, `turbo prune`, `/health`). Web: Vercel, rewriting `/api` to the backend.
- `scripts/` (standalone npm package): `replicate-db.ts`, `copy-demo-seed.ts`.
