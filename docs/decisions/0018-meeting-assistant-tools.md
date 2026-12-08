# 0018. The meeting assistant reads notes and turns through five tools

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

The assistant had one tool, a vector search over `transcript_chunk`. Processing no longer writes transcript chunks or `transcriptEmbeddingsExtractedAt`, so new meetings could not be asked about. Processing now stores sections with embedded summaries ([0017](0017-section-embeddings-and-notes-summary.md)), turns, the summary, action items, decisions and open questions. Users also keep highlights and scratchpad notes. The models are small (GLM-4.7-flash in prod), so every extra tool makes tool choice harder.

## Decision

- **Tools.** The agent has five tools. Their input and output schemas live in `@repo/shared-validations/meeting-assistant`, so web types tool parts without copying them.
  - `searchMeetingSummaries(query)`: cosine search over `meeting_section.embedding`, top 6 sections with a similarity over 0.4, with their meeting and turn range.
  - `getMeetingSummary(meetingId)`: the summary and the section outline with turn ranges.
  - `getTranscriptTurns(meetingId, startTurnIndex, endTurnIndex)`: at most 60 turns.
  - `searchTranscriptTurns(query)`: Postgres full-text search over turn text, top 10 by relevance.
  - `getMeetingNotes(meetingId, kinds)`: any of action items, decisions, open questions, highlights and scratchpad notes. These are one tool, not five, to keep the tool count down. Only the requested kinds are read.
- **Scoping.** The model passes meeting IDs, so every read is filtered on the server to the user's ready, non-deleted meetings. A foreign or unknown ID returns nothing, not an error.
- **Full-text search.** Uses Prisma's `fullTextSearchPostgres` preview (`search` filter, `_relevance` order). The query's letters and digits are OR-joined into a tsquery on the server, so model input never breaks tsquery syntax. There is no index: Postgres builds each turn's tsvector at query time.
- **One assistant everywhere.** The assistant is the same on every page: the request carries no meeting, and the prompt has no "this meeting". The agent finds meetings through the search tools. IDs never appear in replies.
- **Time zone.** The request carries the browser's IANA time zone. The prompt states today's date in it, and tool results give meeting start times in it, with the offset.
- **Prompt.** The agent calls a tool only when the answer needs meeting content.
- **Readiness.** The assistant needs the user to have one `ready` meeting.

**Supersedes** the transcript chunk search. `transcript_chunk` is no longer searched.

## Consequences

- Questions about action items, decisions and open questions are answered from stored rows instead of transcript snippets.
- On a meeting's page, "this meeting" questions are not tied to that meeting. Users name the meeting or the topic instead.
- A search below the similarity cutoff returns no sections, so weak matches fall through to full-text search over turns.
- A question can take several tool steps (at most 6 steps), so answers are slower than with the single search.
- Full-text search reads every turn of the user's ready meetings. A stored tsvector column with a GIN index is the fix when that gets slow.
- Meetings processed before [0016](0016-transcript-section-notes.md) have no sections or turns, so the tools find little in them.
- There is no tool to list meetings by date, so "last Tuesday" questions rely on search results' start times.
