# 8x Fathom AI

> An autonomous AI meeting notetaker and intelligence platform inspired by [fathom.ai](https://fathom.ai). Rebuilt with a modern full-stack architecture featuring calendar sync, automated bot dispatch, dual-worker artifact ingestion, an LLM pipeline that turns each transcript into section notes, and a streaming meeting assistant that answers from them.

🎬 **[Watch the walkthrough here](https://drive.google.com/file/d/1OPYe6P-3xtpgyYdhIc26uHsqfqFXDr-S/view)**

> **Hey, reader!** 👋
>
> This project was built within a 24-hour timeframe, so while the core functionality is complete and the project is live and working, there is definitely room for improvement in terms of code organization, structure, and overall code quality.
>
> Most of the available time was intentionally spent building and validating the core features and functionality that matter most for the project.
>
> I plan to continue refining the codebase in a separate branch, focusing on cleanup, refactoring, and improving maintainability before merging those changes back into the main branch.
>
> For now, the current version is complete, functional, and live.

---

## Features

- **Google-Native Authentication**: Built on Better Auth with offline refresh tokens and incremental Google Calendar OAuth scope authorization.
- **Real-Time Calendar Sync**: Google Calendar push notifications via webhooks + a rolling 2-day sync window + one-click manual "Sync Now".
- **Zero-Click Bot Dispatch**: Automatic bot join for Google Meet prior to start time without manual triggering.
- **Live Call Companion (Ongoing Call)**:
  - Real-time bot connection status indicators (`joining` ➔ `in_waiting_room` ➔ `in_call_recording` ➔ `transcribing` ➔ `completed`).
  - Active call timer.
  - One-click timestamped meeting highlights.
  - Auto-saving debounced meeting scratchpad.
- **Rich Meeting Playback**:
  - Cloudflare R2-hosted video streaming via secure presigned URLs.
  - Interactive transcript with speaker labels, timestamps, and bi-directional video seek synchronization.
- **Automated AI Intelligence**:
  - The transcript is split into topical sections, and each gets notes: a summary, action items with their owner, decisions and open questions, each tied to the moment it was said.
  - Meeting summary written from those notes.
  - Action items with direct timestamp links.
  - Meeting participant and attendance breakdown.
  - Summary recreation with another template (sales, 1:1, stand-up and more) and extra directions.
- **"Ask Fathom" Meeting Assistant**:
  - AI chat interface with streaming responses powered by the Vercel AI SDK.
  - Answers across all your meetings with five tools: semantic search over section summaries (`pgvector`), full-text search over transcript turns, and reads of a meeting's summary, transcript turns and notes (action items, decisions, open questions, highlights, scratchpad).
  - Names the meeting each answer comes from, with playback times like `3:42`.
- **Public Meeting Sharing**: Generate unique, secure public share links (`/share/$shareSlug`) with read-only video playback, synchronized transcripts, and summaries.

---

## Architectural & Design Decisions

1. **BaaS for Bot & Media Orchestration (MeetingBaas)**:
   - Used MeetingBaas API v2 as the Bot-as-a-Service infrastructure to spin up recording bots. This accelerated development significantly and guaranteed an end-to-end media capture pipeline with maximum feature parity within the time limit.
2. **Web-Native In-Call Companion (In-Browser Scratchpad & Highlights)**:
   - Skipped building a separate desktop companion client for real-time highlights and note-taking. Instead, integrated the live recording state, real-time highlight capture, and debounced scratchpad directly into the browser web application (`/meetings/$id` ongoing tab). This saved engineering overhead while delivering a seamless, responsive, and cross-platform experience.

---

## Calendar Event Tracking

> **Note**: Only Google Calendar events associated with a **Google Meet conference** (containing a valid video conference URL) are tracked and synchronized, as these represent actual online meetings on your calendar where the notetaker bot can join and record.

Make sure your Google Calendar event has **Google Meet video conferencing** added:

![Google Meet Directions](./assets/meet-directions.png)

---

## Architecture

8x Fathom coordinates Google Calendar integration, automated bot orchestration via MeetingBaas, artifact streaming to Cloudflare R2, asynchronous background processing workers, an LLM notes pipeline, and a tool-using assistant over the stored notes and transcripts.

```mermaid
flowchart TD
    subgraph External["External Services"]
        GoogleCal["📅 Google Calendar"]
        Baas["🤖 MeetingBaas (Bot BaaS)"]
        LiveMeet["🎥 Live Meeting (Meet)"]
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
```

### Lifecycle Stages

| Phase                                   | Description                                                                                                                                                                                                                                                         |
| :-------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1. Calendar Watch**                   | User connects Google Calendar via incremental OAuth scopes (`calendar.events.readonly`). Backend sets up Google `events.watch` webhooks and synchronizes meetings with valid conference URLs.                                                                       |
| **2. Autonomous Dispatch**              | The background worker cron scans for meetings approaching within the dispatch window (`startTime - buffer`), claims rows via PostgreSQL `FOR UPDATE SKIP LOCKED`, and calls the MeetingBaas Bot API v2.                                                             |
| **3. In-Call & Ongoing**                | The bot enters the call room. The user has access to a live Ongoing Call dashboard with elapsed recording timers, one-click timestamped highlights, and a debounced live scratchpad.                                                                                |
| **4. Artifact Ingestion**               | On call completion (`bot.completed`), ephemeral signed URLs are received. The Ingestion Worker copies raw MP4 video, transcripts, and chat logs into our private Cloudflare R2 bucket.                                                                              |
| **5. AI Pipeline**                      | The AI worker stores the transcript as speaker turns, splits them into topical sections, writes each section's notes (summary, action items, decisions, open questions), embeds the section summaries with pgvector, and writes the meeting summary from the notes. |
| **6. Interactive Playback & Assistant** | Ready meetings feature synchronized video playback with auto-scrolling interactive transcripts, shareable links, and the **"Ask Fathom"** assistant, which answers from the stored notes and transcripts.                                                           |

---

## Tech Stack

### Core Frameworks & Tooling

| Domain                   | Technology                                                   | Description                                                    |
| :----------------------- | :----------------------------------------------------------- | :------------------------------------------------------------- |
| **Monorepo**             | [Turborepo](https://turbo.build/) + [pnpm](https://pnpm.io/) | Workspaces with pnpm catalogs and cached build pipelines       |
| **Language**             | [TypeScript 6](https://www.typescriptlang.org/)              | ESM everywhere (`NodeNext` resolution, strict type validation) |
| **Linting & Formatting** | [oxlint](https://oxc.rs/) + [oxfmt](https://oxc.rs/)         | Rust-powered high-performance linting and formatting           |

### Frontend (`apps/web`)

| Technology          | Purpose                                                                       |
| :------------------ | :---------------------------------------------------------------------------- |
| **React 19**        | Modern UI with React Compiler (`babel-plugin-react-compiler`)                 |
| **Vite 8**          | Next-generation frontend build tooling and local dev server                   |
| **TanStack Router** | Fully type-safe, code-split, file-based client routing                        |
| **TanStack Query**  | Asynchronous server state management, caching, and optimistic updates         |
| **Tailwind CSS 4**  | Semantic theme tokens and utility styling                                     |
| **shadcn/ui**       | Accessible UI primitives built on Base UI (`@base-ui/react`) and Lucide Icons |

### Backend API (`apps/server`)

| Technology      | Purpose                                                                         |
| :-------------- | :------------------------------------------------------------------------------ |
| **Express 5**   | REST API endpoints, streaming responses, and middleware pipeline                |
| **Better Auth** | Authentication engine with Prisma adapter and Google OAuth provider             |
| **Google APIs** | Calendar v3 API client for watch channel registration and event synchronization |

### Background Workers & Processing (`apps/worker`)

| Technology             | Purpose                                                                            |
| :--------------------- | :--------------------------------------------------------------------------------- |
| **Node.js Worker**     | Distributed scheduler with database lock-based task distribution                   |
| **Cloudflare R2**      | S3-compatible persistent object storage for video, audio, and transcript artifacts |
| **@aws-sdk/client-s3** | AWS S3 client and presigned URL generation                                         |

### AI & Database (`packages/ai`, `packages/database`)

| Technology                 | Purpose                                                                                                   |
| :------------------------- | :-------------------------------------------------------------------------------------------------------- |
| **Prisma 7**               | ORM with `@prisma/adapter-pg` connection pooling                                                          |
| **Neon PostgreSQL**        | Serverless Postgres database                                                                              |
| **pgvector**               | Vector extension for section summary embeddings and similarity search                                     |
| **Vercel AI SDK**          | Streaming AI generation, embeddings calculation, and structured outputs                                   |
| **Workers AI / LM Studio** | Models for section notes, summaries and the assistant: Workers AI in production, LM Studio in development |

---

## Monorepo Structure

```
8x-fathom/
├── apps/
│   ├── web/                  # React 19 + Vite 8 frontend application
│   ├── server/               # Express 5 API, Better Auth, and webhook handlers
│   └── worker/               # Background task worker (dispatch, R2 ingestion, AI processing)
│
├── packages/
│   ├── ai/                   # Vercel AI SDK integrations, prompt templates, and embeddings
│   ├── api-client/           # Axios-based typed client with TanStack Query hooks
│   ├── api-contract/         # Zod schemas and TypeScript request/response contracts
│   ├── database/             # Prisma schema, migrations, and database client (@repo/db)
│   ├── env/                  # Environment variable schema validation (@repo/env)
│   ├── meeting-dispatch/     # MeetingBaas Bot API v2 client and scheduler lock utilities
│   ├── r2/                   # Cloudflare R2 bucket integration and S3 client helpers
│   ├── shared-utils/         # Shared date, meeting lifecycle, transcript, and formatting utilities
│   ├── shared-validations/   # Shared Zod domain & entity validation schemas
│   ├── typescript-config/    # Shared base tsconfig configurations
│   └── ui-web/               # shadcn/ui components, tokens, and global CSS styles
│
├── turbo.json                # Turborepo task pipeline definition
├── pnpm-workspace.yaml       # Workspace definitions & shared dependency catalog
├── .oxlintrc.json            # oxlint linter configuration
└── .oxfmtrc.json             # oxfmt formatter configuration
```

---

## Getting Started & Setup

### Prerequisites

- **Node.js**: `>= 22.0.0`
- **pnpm**: `>= 11.0.0`
- **PostgreSQL Database with pgvector**: e.g., [Neon](https://neon.tech)
- **Google Cloud Console Project**: OAuth 2.0 Client with Calendar Scopes enabled
- **MeetingBaas Account**: API Key and Webhook Secret
- **Cloudflare R2 Bucket**: Endpoint, Access Keys, and Bucket Name
- **AI models**: [LM Studio](https://lmstudio.ai) locally, or a Cloudflare account with Workers AI in production

---

### 1. Clone and Install Dependencies

```bash
git clone https://github.com/IamAyaanSk/8x-fathom.git
cd 8x-fathom

# Install all workspace dependencies
pnpm install
```

---

### 2. Environment Configuration

Copy the example environment files for each app:

#### API Server (`apps/server/.env`)

```bash
cp apps/server/.env.example apps/server/.env
```

Fill in the required variables:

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

#### Frontend (`apps/web/.env`)

```bash
cp apps/web/.env.example apps/web/.env
```

```env
VITE_API_URL='http://localhost:3000'
```

#### Background Worker (`apps/worker/.env`)

```bash
cp apps/worker/.env.example apps/worker/.env
```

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

---

### 3. Database Setup & Migrations

Ensure your PostgreSQL instance has `pgvector` enabled (handled automatically by migrations):

```bash
# Generate Prisma Client
pnpm --filter @repo/db db:generate

# Run migrations against your database
pnpm --filter @repo/db db:migrate
```

To view or edit database records visually:

```bash
pnpm --filter @repo/db db:studio
```

---

### 4. Running the Application

Start the web application and API server, then the worker:

```bash
# Web (port 5173) and server (port 3000)
pnpm dev

# Worker (port 3001), in another terminal
pnpm --filter worker dev
```

---

### 5. Webhooks & Local Tunneling

For real-time calendar push notifications and MeetingBaas (you need to setup appropriate webhook URL on MeetingBaaS) live status callbacks in local development:

1. Start an HTTPS tunnel (e.g., using [ngrok](https://ngrok.com/)):
   ```bash
   ngrok http 5173
   ```
2. In your Google Cloud Console, add `https://<your-ngrok-subdomain>.ngrok-free.app/api/auth/callback/google` to the **Authorized redirect URIs**.
3. In your MeetingBaas dashboard, configure the webhook endpoint to:
   `https://<your-ngrok-subdomain>.ngrok-free.app/api/webhooks/meetingbaas`
4. Set `BETTER_AUTH_URL` and `WEB_ORIGIN` in `apps/server/.env` to your public ngrok URL.

---

## Author

Ayaan Shaikh
