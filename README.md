# 8x Fathom AI

**An AI meeting notetaker that joins your calls without being asked, records them, and turns every meeting into searchable notes you can ask questions about.**

Inspired by [fathom.ai](https://fathom.ai) and built from scratch as a production-style, full-stack TypeScript system: calendar sync, automatic bot dispatch, a durable background pipeline, an LLM notes pipeline with retrieval, a tool-using AI assistant, and end-to-end LLM tracing.

[![Watch the 8x Fathom walkthrough on YouTube](https://img.youtube.com/vi/7LFHFsIpDkQ/maxresdefault.jpg)](https://www.youtube.com/watch?v=7LFHFsIpDkQ)

🎬 **[Watch the walkthrough on YouTube](https://www.youtube.com/watch?v=7LFHFsIpDkQ)**

![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/Postgres-pgvector-4169E1?logo=postgresql&logoColor=white)
![Vercel AI SDK](https://img.shields.io/badge/Vercel_AI_SDK-7-000000?logo=vercel&logoColor=white)
![Langfuse](https://img.shields.io/badge/Tracing-Langfuse-0A0A0A)
![Turborepo](https://img.shields.io/badge/Monorepo-Turborepo-EF4444?logo=turborepo&logoColor=white)

---

## At a glance

| What it does                   | How                                                                                                           |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------ |
| Finds your meetings            | Google Calendar OAuth + push webhooks keep a rolling 2-day window in sync                                     |
| Joins and records them         | A worker sends a recording bot (MeetingBaas) about 2 minutes before each Google Meet starts                   |
| Stores the recording           | Video and transcript are streamed to private Cloudflare R2 storage                                            |
| Writes the notes               | An LLM pipeline splits the transcript into topics and writes summaries, action items and decisions            |
| Answers questions              | **Ask Fathom**, a streaming agent with 5 retrieval tools (vector search + full-text search) over all meetings |
| Shows what the AI did, and why | Every LLM call, tool call and retry is traced in **Langfuse**                                                 |

---

## Table of contents

- [Features](#features)
- [Engineering highlights](#engineering-highlights)
- [LLM observability with Langfuse](#llm-observability-with-langfuse)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Documentation and decision records](#documentation-and-decision-records)
- [Getting started](#getting-started)

---

## Features

### Before the meeting

- **Sign in with Google** (Better Auth), with Calendar access requested only when you need it.
- **Real-time calendar sync** through Google push notifications, plus a one-click **Sync now**.
- **Zero-click recording:** a bot joins every Google Meet on your calendar on its own. You can also send one manually.

### During the meeting

- **Live call view** showing the bot's status as it moves through `joining → in_waiting_room → in_call_recording → transcribing → completed`.
- A running call timer, **one-click timestamped highlights**, and an **auto-saving scratchpad**.

### After the meeting

- **Video playback** from private storage through short-lived signed URLs.
- **Interactive transcript** with speakers and timestamps. Click a line to jump the video there, and the transcript follows along as it plays.
- **AI notes for every topic:** the transcript is split into sections, and each one gets a summary, action items with their owner, decisions and open questions, each linked to the moment it was said.
- **Meeting summary** written from those notes, which can be rewritten with another template (sales call, 1:1, stand-up and more) and extra instructions.
- **Participant and attendance breakdown.**
- **Public share links** (`/share/<slug>`) with read-only playback, transcript and notes.

### Ask Fathom: an assistant over all your meetings

- A chat that streams its answers, built on the Vercel AI SDK.
- The agent picks from **five tools**: semantic search over section summaries (pgvector), full-text search over the transcript, and reads of a meeting's summary, transcript or notes.
- Every answer names the meeting it came from, with clickable playback times such as `3:42`.

### For reviewers

- A **read-only demo account** to explore the product without connecting a calendar or joining a call.

---

## Engineering highlights

The parts of the system that took the most thought (🤞 U can go through ADR as they cover the decision and why I took it):

- **Postgres as the job queue.** There is no Redis or queue service. Meeting rows carry their own state, and workers claim them with `FOR UPDATE SKIP LOCKED` plus a lease, so more than one worker can run without doing the same job twice, and a crashed worker's job is picked up again once its lease expires. ([ADR 0004](docs/decisions/0004-postgres-as-queue.md), [ADR 0010](docs/decisions/0010-bot-dispatch-lease.md))
- **A strict meeting state machine.** Every transition is a single conditional write, so late or duplicate webhooks cannot move a meeting backwards. Import and AI processing retry with backoff up to 7 times and keep the last error. ([ADR 0013](docs/decisions/0013-meeting-state-machine.md))
- **No database transaction held across external calls.** Bot dispatch claims the row, commits, then calls MeetingBaas. If the claim was lost in the meantime, the new bot is told to leave, so no bot ends up untracked. ([ADR 0010](docs/decisions/0010-bot-dispatch-lease.md))
- **A multi-step LLM pipeline with validation.** Transcript → speaker turns → topical sections → per-section notes → embeddings → summary. Model output is checked (for example, that every note cites a turn inside its own section), and a step that fails its checks is retried. ([ADR 0014](docs/decisions/0014-transcript-turns.md) to [ADR 0017](docs/decisions/0017-section-embeddings-and-notes-summary.md))
- **Hybrid retrieval for the assistant.** Vector similarity over section summaries and Postgres full-text search over transcript turns, chosen by the agent itself through tool calls. ([ADR 0018](docs/decisions/0018-meeting-assistant-tools.md))
- **Cost-aware model choice.** Cloudflare Workers AI in production, at about **$0.02 for an hour-long meeting**, and LM Studio locally so development costs nothing. Every AI call has an output token budget. ([ADR 0026](docs/decisions/0026-ai-output-budgets.md), [ADR 0027](docs/decisions/0027-glm-5-3-flash-in-production.md))
- **End-to-end type safety.** API shapes are defined once as Zod schemas in `api-contract` and shared by the server and a typed client with TanStack Query hooks. Strict TypeScript with no `any`, and environment variables validated at startup.
- **Decisions are written down.** 27 Architecture Decision Records explain why the system is built this way, and a [known issues](docs/known-issues.md) list names the weak spots and how to fix them. (😛 Yeah there are some known weak spots and I will revisit them in future. Currently this project is in very early stage and solely tested and improved by me)

---

## LLM observability with Langfuse

Small, cheap models are fast and inexpensive, but they sometimes return output that fails validation. To make that debuggable, **every AI call in the system is traced in [Langfuse](https://langfuse.com)** through OpenTelemetry.

![Langfuse trace of an Ask Fathom question, showing the agent's steps, tool calls and answer](./assets/langfuse-tracing.png)

_An `ask-fathom` trace in Langfuse. The question "What was my demo meet about? And list the action items" runs in 3 agent steps over 7.5 s: the model calls `searchMeetingSummaries` (which embeds the query and runs a vector search), then `getMeetingNotes` for the action items, then writes the answer. Each step shows its model, latency, input and output._

**What is traced**

| Trace             | Type  | What it contains                                                                                                                                                            |
| :---------------- | :---- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `process-meeting` | Chain | One trace per processing attempt: `split-transcript-sections`, `write-section-notes`, embeddings and `write-meeting-summary`, with the outcome (`ready`, `retry`, `failed`) |
| `ask-fathom`      | Agent | One trace per question: every model step, every tool call with its arguments and results, and the final answer                                                              |

**How it is organised**

- **Sessions group related traces.** All attempts at processing one meeting share the session `meeting:<id>`, so retries can be read in order. All turns of a chat share the session `chat:<id>`.
- **Readable names.** Each call is named after what it does (`write-section-notes`) instead of the SDK's default `invoke_agent <model>`, using a custom OpenTelemetry span processor.
- **Filterable** by user (by ID, never by email), environment, step, latency, token usage and cost. Retries are tagged `retry`, and failed steps are marked as errors.
- **Optional.** Tracing turns on only when both Langfuse keys are set. Without them, AI calls run as usual, untraced.

Implementation: [`packages/ai/src/telemetry.ts`](packages/ai/src/telemetry.ts). Design and trade-offs: [ADR 0022](docs/decisions/0022-llm-tracing-langfuse.md).

---

## Architecture

Three apps share a set of packages: a **React web app**, an **Express API**, and a **background worker**. PostgreSQL holds all state, and Cloudflare R2 holds recordings.

```mermaid
flowchart TD
    subgraph External["External Services"]
        GoogleCal["📅 Google Calendar"]
        Baas["🤖 MeetingBaas (Bot BaaS)"]
        LiveMeet["🎥 Live Meeting (Meet)"]
        Langfuse["🔭 Langfuse (LLM Tracing)"]
    end

    subgraph CoreBackend["Backend & Database"]
        Backend["⚡ Express 5 API (apps/server)<br/>• Better Auth (OAuth & Calendar Scopes)<br/>• Webhook Ingestion (Svix)<br/>• REST API & Streaming Chat"]
        DB[("🐘 PostgreSQL (Neon + pgvector)<br/>• Meetings, Users, Sessions<br/>• Highlights, Scratchpads, Action Items<br/>• Transcript Turns, Sections & Notes<br/>• Section Embeddings (pgvector)")]
    end

    subgraph Storage["Cloud Storage"]
        R2[("🪣 Cloudflare R2 Bucket<br/>• MP4 Video Playback<br/>• Full JSON Transcripts<br/>• Chat Artifacts")]
    end

    subgraph Workers["Async Worker Pipeline (apps/worker)"]
        Scheduler["⏰ Dispatch Scheduler<br/>(FOR UPDATE SKIP LOCKED)"]
        IngestionWorker["📦 Ingestion Worker<br/>(Download Signed URLs ➔ Sync to R2)"]
        SummaryWorker["🧠 AI Processing Worker<br/>(Vercel AI SDK + Workers AI / LM Studio)"]
    end

    subgraph FrontendApp["Frontend (apps/web)"]
        WebUI["💻 React 19 + TanStack Web App<br/>• Live Ongoing Call & Scratchpad<br/>• Synced Video + Interactive Transcript<br/>• Ask Fathom Assistant<br/>• Public Share Pages"]
    end

    %% Calendar Sync Flow
    GoogleCal -->|"1. Watch Webhook & Sync Events"| Backend
    Backend -->|"Persist Events"| DB

    %% Bot Dispatch
    Scheduler -->|"2. Check Upcoming (Start - Buffer)"| DB
    Scheduler -->|"3. Spin New Bot"| Baas
    Baas -->|"4. Bot Joins Meeting"| LiveMeet

    %% Live updates
    Baas -->|"5. Bot Status Webhook"| Backend
    Backend -->|"Update baasStatus"| DB
    DB <-->|"Poll / Stream Status"| FrontendApp

    %% Artifact Ingestion
    Baas -->|"6. bot.completed (Signed Artifact URLs)"| Backend
    Backend -->|"Set status: importing"| DB
    IngestionWorker -->|"7. Pull Signed URLs"| DB
    IngestionWorker -->|"8. Upload Video & Transcripts"| R2
    IngestionWorker -->|"Set status: pending"| DB

    %% AI Processing
    SummaryWorker -->|"9. Fetch Transcripts"| R2
    SummaryWorker -->|"10. Store Turns, Section Notes, Embeddings & Summary"| DB
    SummaryWorker -->|"Set status: ready"| DB

    %% User Interaction & Assistant
    FrontendApp <-->|"11. Playback & Assistant Questions"| Backend
    Backend -->|"Section Search (pgvector) & Turn Full-Text Search"| DB
    Backend -->|"Presigned Playback URLs"| R2

    %% Tracing
    SummaryWorker -.->|"Traces"| Langfuse
    Backend -.->|"Traces"| Langfuse
```

### A meeting's lifecycle

| Phase                         | What happens                                                                                                                                                                                |
| :---------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1. Calendar watch**         | The user grants calendar access (`calendar.events.readonly`). The server registers a Google `events.watch` webhook and syncs meetings that have a Google Meet link.                         |
| **2. Dispatch**               | Every 60 seconds the worker looks for meetings about to start, claims them with `FOR UPDATE SKIP LOCKED` and a lease, and asks MeetingBaas for a bot.                                       |
| **3. In call**                | The bot joins. MeetingBaas webhooks move the meeting's status forward, and the user sees it live alongside the timer, highlights and scratchpad.                                            |
| **4. Import**                 | On `bot.completed`, the worker streams the MP4 video, transcript and chat from short-lived signed URLs into private R2 storage.                                                             |
| **5. AI pipeline**            | The worker stores the transcript as speaker turns, splits it into topical sections, writes each section's notes, embeds the section summaries with pgvector and writes the meeting summary. |
| **6. Playback and assistant** | The meeting is ready: synced video and transcript, notes, share links, and **Ask Fathom** answering from the stored notes and transcripts.                                                  |

A fallback job checks quiet bots every 10 minutes in case a webhook is missed.

> **Note:** only Google Calendar events with **Google Meet video conferencing** are tracked, since those are the meetings a bot can join. Add Meet to an event like this:
>
> ![Adding Google Meet to a calendar event](./assets/meet-directions.png)

---

## Tech stack

| Layer         | Technology                                                                                                       |
| :------------ | :--------------------------------------------------------------------------------------------------------------- |
| **Monorepo**  | [Turborepo](https://turbo.build/) + [pnpm](https://pnpm.io/) workspaces and catalogs, Node ≥ 22, ESM             |
| **Language**  | TypeScript 6 (strict)                                                                                            |
| **Frontend**  | React 19 with React Compiler, Vite 8, TanStack Router + Query, Tailwind CSS 4, shadcn/ui on Base UI              |
| **API**       | Express 5, Zod 4, Better Auth (Google OAuth, Prisma adapter), Google Calendar API, Svix webhook verification     |
| **Data**      | PostgreSQL on [Neon](https://neon.tech) with pgvector, Prisma 7                                                  |
| **Storage**   | Cloudflare R2 through the AWS S3 SDK and presigned URLs                                                          |
| **Recording** | MeetingBaas v2 Bot API, Deepgram transcription                                                                   |
| **AI**        | Vercel AI SDK 7: Cloudflare Workers AI (GLM-5.3 Flash, Qwen3 embeddings) in production, LM Studio in development |
| **Tracing**   | Langfuse Cloud over OpenTelemetry                                                                                |
| **Tooling**   | oxlint (type-aware) and oxfmt, both written in Rust                                                              |
| **Deploy**    | Web on Vercel. Server and worker as Docker images built with `turbo prune`                                       |

---

## Project structure

```
8x-fathom/
├── apps/
│   ├── web/                  # React 19 + Vite 8 frontend
│   ├── server/               # Express 5 API, Better Auth and webhook handlers
│   └── worker/               # Background jobs: dispatch, R2 import, AI processing
│
├── packages/
│   ├── ai/                   # AI agents, prompts, embeddings and Langfuse tracing
│   ├── api-client/           # Typed API client with TanStack Query hooks
│   ├── api-contract/         # Zod request/response schemas (single source of truth)
│   ├── database/             # Prisma schema, migrations and client (@repo/db)
│   ├── env/                  # Environment variable validation (@repo/env)
│   ├── meeting-dispatch/     # MeetingBaas client and leased dispatch claim
│   ├── r2/                   # Cloudflare R2 upload and signed URL helpers
│   ├── shared-utils/         # Meeting status, transcript and date utilities
│   ├── shared-validations/   # Shared Zod domain schemas
│   ├── typescript-config/    # Shared tsconfig presets
│   └── ui-web/               # UI components and theme tokens
│
├── docs/                     # Architecture, conventions, ADRs, known issues
└── assets/                   # README images
```

---

## Documentation and decision records

| Doc                                          | What's inside                                               |
| :------------------------------------------- | :---------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md) | System overview, packages, meeting lifecycle and data model |
| [docs/conventions.md](docs/conventions.md)   | Code rules and how to add an endpoint                       |
| [docs/decisions/](docs/decisions/README.md)  | 27 Architecture Decision Records: what was decided and why  |
| [docs/known-issues.md](docs/known-issues.md) | Known weak spots, what you would see, and the likely fix    |

> **About this project:** the first working version was built in a 24-hour sprint, with the time spent on getting the core features working end to end. It has since been reworked and hardened, and the decision records above document each step.

---

## Getting started

### Prerequisites

- **Node.js** `>= 22` and **pnpm** `>= 11`
- **PostgreSQL with pgvector**, for example [Neon](https://neon.tech)
- **Google Cloud project** with an OAuth 2.0 client and the Calendar API enabled
- **MeetingBaas** account (API key and webhook secret) and a **Deepgram** API key
- **Cloudflare R2** bucket (endpoint, access keys and bucket name)
- **AI models:** [LM Studio](https://lmstudio.ai) locally, or a Cloudflare account with Workers AI in production
- **Optional:** a [Langfuse](https://langfuse.com) project for tracing

### 1. Clone and install

```bash
git clone https://github.com/IamAyaanSk/8x-fathom.git
cd 8x-fathom
pnpm install
```

### 2. Configure the environment

Copy each app's example file and fill it in:

```bash
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
cp apps/worker/.env.example apps/worker/.env
```

<details>
<summary><strong>API server</strong> (<code>apps/server/.env</code>)</summary>

```env
PORT='3000'
NODE_ENV='development'

# Neon PostgreSQL connection strings
DATABASE_URL='postgresql://user:password@ep-pooler.neon.tech/neondb?sslmode=require'
DATABASE_URL_UNPOOLED='postgresql://user:password@ep-direct.neon.tech/neondb?sslmode=require'

# Better Auth & Security
BETTER_AUTH_SECRET='generate-a-secure-random-secret'
BETTER_AUTH_URL='http://localhost:5173'
BASE_URL='http://localhost:3000'
WEB_ORIGIN='http://localhost:5173'

# Google OAuth (Must have Calendar Scopes enabled)
GOOGLE_CLIENT_ID='your-google-client-id.apps.googleusercontent.com'
GOOGLE_CLIENT_SECRET='your-google-client-secret'

# MeetingBaas and its transcription provider
MEETINGBAAS_API_KEY='your-meetingbaas-api-key'
MEETINGBAAS_WEBHOOK_SECRET='whsec_your-webhook-secret'
DEEPGRAM_API_KEY='your-deepgram-api-key'

# Cloudflare R2
R2_ACCESS_KEY_ID='your-r2-access-key-id'
R2_SECRET_ACCESS_KEY='your-r2-secret-access-key'
R2_BUCKET='your-r2-bucket-name'
R2_ENDPOINT='https://your-account-id.r2.cloudflarestorage.com'

# AI: LM Studio in development.
# In production set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (Workers AI) instead.
LM_STUDIO_BASE_URL='http://localhost:1234/v1'
LM_STUDIO_API_KEY='lm-studio'

# Optional: Langfuse tracing of AI calls (ADR 0022). Set both keys, or neither to leave tracing off.
# LANGFUSE_PUBLIC_KEY='pk-lf-...'
# LANGFUSE_SECRET_KEY='sk-lf-...'
# LANGFUSE_BASE_URL='https://cloud.langfuse.com' # default (EU); https://us.cloud.langfuse.com for the US
```

</details>

<details>
<summary><strong>Frontend</strong> (<code>apps/web/.env</code>)</summary>

```env
VITE_API_URL='http://localhost:3000'
```

</details>

<details>
<summary><strong>Background worker</strong> (<code>apps/worker/.env</code>)</summary>

```env
PORT='3001'
NODE_ENV='development'

# Use the pooled connection string for runtime queries
DATABASE_URL='postgresql://user:password@ep-pooler.neon.tech/neondb?sslmode=require'

# MeetingBaas & Storage (matches server)
MEETINGBAAS_API_KEY='your-meetingbaas-api-key'
DEEPGRAM_API_KEY='your-deepgram-api-key'
R2_ACCESS_KEY_ID='your-r2-access-key-id'
R2_SECRET_ACCESS_KEY='your-r2-secret-access-key'
R2_BUCKET='your-r2-bucket-name'
R2_ENDPOINT='https://your-account-id.r2.cloudflarestorage.com'

# AI: LM Studio in development.
# In production set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (Workers AI) instead.
LM_STUDIO_BASE_URL='http://localhost:1234/v1'
LM_STUDIO_API_KEY='lm-studio'

# Optional: Langfuse tracing of AI calls (ADR 0022). Set both keys, or neither to leave tracing off.
# LANGFUSE_PUBLIC_KEY='pk-lf-...'
# LANGFUSE_SECRET_KEY='sk-lf-...'
# LANGFUSE_BASE_URL='https://cloud.langfuse.com' # default (EU); https://us.cloud.langfuse.com for the US
```

</details>

### 3. Set up the database

Migrations enable `pgvector` automatically.

```bash
pnpm --filter @repo/db db:generate   # generate the Prisma client
pnpm --filter @repo/db db:migrate    # run migrations
pnpm --filter @repo/db db:studio     # optional: browse the data
```

### 4. Run it

```bash
pnpm dev                    # web (port 5173) and server (port 3000)
pnpm --filter worker dev    # worker (port 3001), in another terminal
```

### 5. Webhooks in local development

Google Calendar push notifications and MeetingBaas status callbacks need a public HTTPS URL:

1. Start a tunnel, for example with [ngrok](https://ngrok.com/): `ngrok http 5173`
2. In Google Cloud Console, add `https://<your-subdomain>.ngrok-free.app/api/auth/callback/google` to **Authorized redirect URIs**.
3. In the MeetingBaas dashboard, set the webhook endpoint to `https://<your-subdomain>.ngrok-free.app/api/webhooks/meetingbaas`.
4. Set `BETTER_AUTH_URL` and `WEB_ORIGIN` in `apps/server/.env` to your ngrok URL.

### Quality checks

```bash
pnpm check-types && pnpm lint && pnpm format
```

---

## Author

**Ayaan Shaikh** · [ayaan.dev](https://ayaan.dev) · [GitHub](https://github.com/IamAyaanSk)
