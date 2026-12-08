# 0014. Transcripts are stored as turns, without embeddings

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Agents will read a meeting's transcript turn by turn instead of searching embedded chunks, and RAG will no longer use transcript embeddings. `TranscriptChunk` packs utterances into ~2800-char windows and needs an embedding per row. The transcript parsers drop Deepgram's per-word confidence, so an agent cannot tell a misheard word from a spoken one.

## Decision

- Processing stores one `TranscriptTurn` row per non-empty utterance, in order of start time:
  - `turnIndex`, `startSec`, `endSec`, `speaker` and `text`
  - `metadata` (`meetingTranscriptTurnMetadataSchema`): the utterance confidence, its language, and the low-confidence words with their timings and scores
- No embeddings are made for turns.
- Words below 0.6 confidence are marked `[word?]` in `text`, with trailing punctuation kept outside. When the utterance text and its words do not line up one to one, the text is left unmarked. The words are still listed in `metadata`.
- Parsing lives in `@repo/shared-utils/transcript` (`getMeetingTranscriptTurns`). The worker step is `ingestMeetingTranscriptTurns`.
- The turns step runs before the summary and action items. It is the first point where the transcript can fail a meeting for good:
  - the transcript is missing or unparseable
  - it has fewer than 50 words (`Meeting was too short`)

  Failing at this point means no LLM call is made for such a meeting.

- The write is idempotent, as in the other steps. In one transaction, a conditional update sets `transcriptTurnsIngestedAt` first, then the turns are inserted. Rows therefore exist exactly when the marker is set.

**Refines [0013](0013-meeting-state-machine.md).** A meeting becomes `ready` only once `transcriptTurnsIngestedAt` is also set. A transcript under 50 words is a new cause of final processing failure.

## Consequences

- Agents get speaker turns with timings, and they can see which words the transcription is unsure of.
- Meetings processed before this change have no turns. They are not backfilled.
- `TranscriptChunk`, its embeddings and the vector search stay in place until they are removed in a later change.
- Very short meetings end as "Failed processing" instead of getting a summary.
