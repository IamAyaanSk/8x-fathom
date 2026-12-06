# 0017. Section summaries are embedded, and the summary is written from section notes

- **Status:** Accepted
- **Date:** 2026-12-06

## Context

Sections now have stored notes ([0016](0016-transcript-section-notes.md)). The meeting summary was still written from the whole raw transcript, both in processing and when the user recreates it with another template. Section summaries had no embeddings to search them by.

## Decision

- **Section embeddings.** After the sections step, each section is embedded from `Meeting: <title>\nSection: <section title>\n<summary>`. The vector goes into a new nullable `meeting_section.embedding` (`vector(1024)`, raw SQL only), in one transaction behind a new marker, `sectionEmbeddingsExtractedAt`, set first. Transcript chunk embeddings and RAG search are unchanged.
- **Summary from notes.** `generateMeetingSummary` in `@repo/ai` makes one call from the stored notes and a template: section titles, types, gists and summaries, plus the meeting's action items (with owner), decisions and open questions. The system prompt asks for a short summary that keeps every decision, action item, open question, name, number and date, and adds no facts.
- **Worker.** `ingestMeetingSummary` replaces the whole-transcript summary step. It uses `enhanced` and writes only while `summary` is null. It runs after the deprecated action items step.
- **Template.** Each summary is stored with the template it was written with, in `summaryTemplate`.
- **Recreate.** The Recreate summary endpoint always regenerates from the notes, with the chosen template and instructions. A meeting without sections gets a 409.

**Refines [0013](0013-meeting-state-machine.md) and [0016](0016-transcript-section-notes.md).** A meeting becomes `ready` only once `sectionEmbeddingsExtractedAt` is also set.

## Consequences

- The summary no longer reads the transcript, so it is built from validated notes and a much smaller prompt.
- Each Recreate is one LLM call, even with the same template and instructions. That call is small, since the input is the notes.
- Until the deprecated action items step is removed, its items are passed to the summary too, mostly as rewordings of the section ones.
- Meetings processed before 0016 have no sections and cannot be recreated (409). There is no prod data, and that path will be deleted.
- Section embeddings are stored but not searched yet.
