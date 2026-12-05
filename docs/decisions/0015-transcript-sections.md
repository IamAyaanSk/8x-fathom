# 0015. Transcript turns are split into sections by one LLM call

- **Status:** Accepted
- **Date:** 2026-12-05

## Context

The new summary and action items pipeline works on parts of a meeting instead of the whole transcript at once. It needs the turns ([0014](0014-transcript-turns.md)) grouped into topical sections whose boundaries follow real topic changes. Later steps rely on every turn belonging to exactly one section.

## Decision

- After the turns step, one structured-output call (`generateMeetingTranscriptSections` in `@repo/ai`) returns `sections`, each with:
  - `startTurnIndex`, `endTurnIndex` (inclusive)
  - `title`, `gist`
  - `type`: `discussion`, `decision`, `planning`, `status_update`, `presentation`, `q_and_a` or `small_talk`
- The whole transcript goes into one call. We assume it fits in the model's context and will revisit if it does not.
- Coverage is enforced in code, not only asked for in the prompt. Sections must be in order, start at turn 0, follow each other with no gap or overlap, and end at the last turn. Otherwise the call throws.
- The worker step is `runTranscriptSectionsStep`. Sections are held in memory for the next step; nothing is stored yet.
- A failed sections call is a step error: the meeting is not marked `ready` that run and is retried, as for the other steps. With no marker yet, the call runs on every processing attempt.
- LM Studio is configured with `supportsStructuredOutputs`, so dev requests send `json_schema` (it rejects `json_object`). Workers AI already does.

**Refines [0013](0013-meeting-state-machine.md) and [0014](0014-transcript-turns.md).** A run marks a meeting `ready` only when no step reported an error, besides every marker being set.

## Consequences

- Later steps get validated, gap-free turn ranges to summarize and extract from.
- Until sections are stored behind a marker, each attempt pays for one more LLM call, including retries where everything else is already done.
- A model that keeps breaking the coverage rules (more likely with the small dev model) uses up the retries and fails the meeting.
