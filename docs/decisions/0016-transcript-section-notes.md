# 0016. Sections are stored with notes written in one LLM call

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

Sections ([0015](0015-transcript-sections.md)) were held in memory only, so the sections call ran again on every attempt. The next step summarizes each section and pulls out its action items, decisions and open questions. These must be faithful to the transcript, and a player must be able to jump to each one.

## Decision

- **Section limit.** A meeting has at most 8 sections. The prompt asks for it. When the model still returns more, the sections call is made once more, and if it is still over the limit the step fails.
- **Notes call.** Each section's turns are attached by its turn range. All sections then go into one structured-output call (`generateMeetingSectionNotes` in `@repo/ai`):
  - Turns go in as plain text lines (`[<turn index>] <speaker>: <text>`), not JSON.
  - It returns, per section, a `summary` plus `actionItems` (`owner`, `text`), `decisions` and `openQuestions` (`text`).
  - The system prompt asks for every important point and forbids adding facts.
- **Checks in code.** There must be exactly one entry per section, in order. Every item cites a `turnIndex` inside its section, otherwise the call throws. The item's `timestampSec` is the floor of that turn's `startSec`, so the model never writes timestamps.
- **Storage.** One transaction behind a new marker, `transcriptSectionsExtractedAt` (set first, as in the other steps):
  - `MeetingSection`: index, turn range, title, gist, type, summary
  - `ActionItem`: the existing table, with a new nullable `owner` column
  - `MeetingDecision`, `MeetingOpenQuestion`
  - Items are meeting-level rows with `timestampSec`, not linked to a section.
- **Worker step.** `ingestMeetingTranscriptSections` replaces `runTranscriptSectionsStep`. Both calls run only while the marker is unset.
- **Old step.** The whole-transcript action items step (`generateMeetingActionItems`, `actionItemsExtractedAt`) is deprecated and will be removed.
- **API.** `owner`, sections, decisions and open questions are not exposed yet.

**Refines [0013](0013-meeting-state-machine.md) and [0015](0015-transcript-sections.md).** A meeting becomes `ready` only once `transcriptSectionsExtractedAt` is also set. Sections are now stored, so a retry no longer repeats the sections calls once they succeed.

## Consequences

- Each section has a stored summary, and every action item, decision and open question has a seekable timestamp.
- A model that keeps breaking the section limit or the turn rules uses up the retries and fails the meeting.
- Until the old step is removed, new meetings get two sets of action items, and the UI shows the new ones without their owner.
- Meetings processed before this change have no sections and are not backfilled.
