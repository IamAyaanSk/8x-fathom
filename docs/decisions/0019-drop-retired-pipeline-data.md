# 0019. The retired pipeline's data and code are removed

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

The new processing pipeline ([0014](0014-transcript-turns.md) to [0017](0017-section-embeddings-and-notes-summary.md)) and the assistant tools ([0018](0018-meeting-assistant-tools.md)) are live. Processing no longer writes transcript chunks, `transcriptEmbeddingsExtractedAt` or `actionItemsExtractedAt`, and nothing searches the chunks. The whole-transcript action items agent was kept until now only so the old step could be switched back on. The server still read the last chunk to report a recording's duration, so new meetings fell back to their calendar length.

## Decision

- **Schema.** One migration drops `transcript_chunk`, `meeting.actionItemsExtractedAt` and `meeting.transcriptEmbeddingsExtractedAt`. The `vector` extension stays for `meeting_section.embedding`.
- **Code.** The whole-transcript action items agent (`generateMeetingActionItems`) and the plain-text transcript formatter that fed it are deleted. `@repo/ai` exports only what the apps import.
- **Recording duration.** The list, detail and share endpoints share one helper, `getRecordingDurationSec`. It returns the end of the last transcript turn, then the time from recording start to artifact import, then the calendar length.
- **Older meetings.** Meetings processed before [0016](0016-transcript-section-notes.md) are kept as they are, and are neither backfilled nor deleted. Recreate summary answers them with a 409 for good. Action items written by the old step stay, without an owner.
- **Ask Fathom gating.** The web app gates the assistant the same way on every page. It is disabled for the demo account, without a connected calendar, or until any meeting is ready. A meeting page no longer waits for its own meeting.
- **Demo seed.** `copy-demo-seed` copies turns, sections with their embeddings, decisions, open questions and action item owners instead of chunks.
- **Env.** The server and worker stop requiring variables no code reads: `OPENAI_API_KEY`, `CLOUDFLARE_API_GATEWAY`, `R2_ACCOUNT_ID`, and in the worker `MEETINGBAAS_WEBHOOK_SECRET` and `BASE_URL`.

**Refines [0014](0014-transcript-turns.md), [0016](0016-transcript-section-notes.md), [0017](0017-section-embeddings-and-notes-summary.md) and [0018](0018-meeting-assistant-tools.md).** The chunk table and the two markers that 0014 and 0016 kept "until a later change" are gone.

## Consequences

- New meetings report their real recording length again.
- The old transcript chunks and their embeddings are deleted with the table. They cannot be restored except from a backup.
- Meetings processed before the turns step ([0014](0014-transcript-turns.md)) have no turns, so their duration comes from the import time or the calendar.
- Turning the whole-transcript action items step back on would mean restoring the agent from git history.
- Deployments can drop the removed env vars. Keeping them set is harmless.
