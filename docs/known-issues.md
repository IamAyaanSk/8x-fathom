# Known issues

Weak spots we know about and chose not to fix yet, because the app is an internal prototype. Each entry says what you would see if it bites, where to look, and the likely fix. When you fix one, delete its entry, and write an ADR if the fix is a decision.

Last reviewed: 2026-12-08.

## AI pipeline

### One wrong turn index fails the whole notes call

- **You'll see:** a meeting retrying or failing with `Section N notes cite turn X, outside its turns A to B`. In traces, `write-section-notes` errors. The local 4B model hit this in 2 of 5 test runs.
- **Where:** `_withTimestamp` in `packages/ai/src/agents/section-notes-agent.ts`.
- **Why it hurts:** one bad citation among dozens throws away every section's notes. Sections are stored only together with their notes ([ADR 0016](decisions/0016-transcript-section-notes.md)), so each retry also pays for the sections call again.
- **Fix:** repair instead of rejecting. Snap the item to the nearest turn inside its section, or drop only that item, and log it.

### Notes for every section come from one call

- **You'll see:** long meetings (an hour or more) failing on `write-section-notes` with a schema error or `hit the output token limit`, while short meetings pass.
- **Where:** `generateMeetingSectionNotes` in `packages/ai/src/agents/section-notes-agent.ts`.
- **Fix:** write notes one section at a time. Prompts and outputs get smaller, a retry covers only the failed section, and sections can run in parallel. The cost is more calls. Supersede [ADR 0016](decisions/0016-transcript-section-notes.md) if you do it.

### The summary only sees the notes

- **You'll see:** a summary missing a detail that the transcript has, such as a deadline. In one local test run, "by Friday" was dropped from an action item.
- **Where:** `packages/ai/src/agents/summary-agent.ts`, by design ([ADR 0017](decisions/0017-section-embeddings-and-notes-summary.md)).
- **Fix:** check the section notes first. If the detail is missing there, tighten the notes prompt. Feed the transcript to the summary only if the notes cannot be made reliable.

### Output budgets are not checked against production

- **You'll see:** `... hit the output token limit` errors, or long reasoning traces, in Langfuse.
- **Where:** `AI_MAX_OUTPUT_TOKENS` in `packages/ai/src/model.ts` ([ADR 0026](decisions/0026-ai-output-budgets.md)). The budgets were sized against the local model, where reasoning was over 80% of each call's output.
- **Fix:** raise the budget of the call that hits its limit, or turn reasoning down for that call if the provider supports it.

## Assistant

### No rate limit on AI endpoints

- **You'll see:** high Workers AI bills, or one user flooding the API.
- **Where:** `POST /meetings/assistant` (up to 6 model steps and an embedding per request) and `POST /meetings/:id/summary/generate`.
- **Fix:** add a per-user rate limit before anyone outside the team gets access.

### The chat history lives in the browser

- **You'll see:** "This chat is full" after a handful of questions that read long transcript ranges.
- **Where:** `isMeetingAssistantChatFull` in `apps/web/src/lib/meeting-assistant-api.ts`, and the 250 KB limit in [ADR 0025](decisions/0025-assistant-chat-size-limit.md).
- **Fix:** store chats on the server and send only the newest message, or drop old tool results from the history before sending.

### Ask Fathom is enabled for meetings it cannot search

- **You'll see:** an account whose only meetings were processed before [ADR 0016](decisions/0016-transcript-section-notes.md) gets "nothing found" for every question.
- **Where:** the `readyMeeting` check in `apps/server/src/v1/controllers/meeting/assistant.ts` and `useAskFathomDisabledReason` in the web app.
- **Fix:** also require `sectionEmbeddingsExtractedAt` to be set, on both sides.

## Data

### No search indexes

- **You'll see:** slow `searchTranscriptTurns` or `searchMeetingSummaries` calls as transcripts pile up.
- **Where:** `apps/server/src/services/meeting/assistant.ts`. Full-text search on `transcript_turn.text` and vector search on `meeting_section.embedding` both scan every row.
- **Fix:** add a GIN index on `to_tsvector('english', text)`, and move the search to raw SQL so that the index gets used. Add an HNSW index with `vector_cosine_ops`. Prisma cannot model either one, and `migrate dev` may see hand-written indexes as drift and try to drop them. Run `prisma migrate diff` before committing.

### Recording length can come out short

- **You'll see:** a player length a little shorter than the recording when people talk over each other.
- **Where:** `RECORDING_DURATION_SELECT` in `apps/server/src/services/meeting/index.ts`. It takes the last turn by `turnIndex` instead of the latest `endSec`.
- **Fix:** order by `endSec: 'desc'`.

## Privacy

### Share links show more than before

- Shared pages now show decisions, open questions, chapter summaries and action item owners ([ADR 0021](decisions/0021-meeting-notes-in-the-web-app.md)). This applies to links shared before the change too. Before going public, say so in the share dialog.

### The privacy page names no data processors

- Langfuse Cloud receives full transcripts and answers ([ADR 0022](decisions/0022-llm-tracing-langfuse.md)), and MeetingBaas, Deepgram, Cloudflare and Neon all process meeting data. `apps/web/src/routes/privacy.tsx` names none of them. Fix this before going public.
