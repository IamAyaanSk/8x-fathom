# 0021. Meeting notes are shown in the web app, and assistant answers cite their sources

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Processing stores sections, decisions, open questions and action item owners ([0016](0016-transcript-section-notes.md)), but no endpoint exposed them, so the web app showed only the summary and the action item text. The assistant's tool results carry the meetings and moments an answer drew on ([0018](0018-meeting-assistant-tools.md)), but the chat showed only the model's text, and the prompt forbids it from writing meeting IDs or links. The chat was also created per panel, so a conversation started in the header sheet was lost on a meeting page.

## Decision

- **API.** The meeting detail and share detail carry `sections`, `decisions`, `openQuestions` and action item `owner`. A section is timed from the floor of its first turn's start to the ceiling of its last turn's end. Shapes live in `shared-validations` (`meetingSectionSchema`, `meetingTimedNoteSchema`, `MEETING_SECTION_TYPES`), and the assistant tool schemas reuse them.
- **Notes tab.** A meeting page and a shared page have AI Summary · Notes · Transcript tabs. Notes lists decisions and open questions with the chapter each came up in, action items with owners, and a chapter timeline that follows playback. Action items move out of the sidebars. The scrubber is split at chapter starts.
- **Deep link.** `/meetings/$meetingId?t=<seconds>` cues the recording at that moment without autoplaying.
- **Sources.** The web app derives an answer's sources from its tool parts, not from its text. It prefers meetings a tool read, and falls back to meetings a search found. Their moments link with `?t=`, or seek in place on the meeting that is open. A bare `m:ss` in the answer becomes a link when exactly one meeting is cited.
- **One conversation.** A single `Chat` instance lives in a provider in the dashboard layout, so the header sheet and meeting pages share it. It is dropped on sign-out.
- **Markdown.** Streamdown replaces react-markdown, for both chat replies and the AI summary, so markdown that is still streaming renders without flicker.

**Refines [0016](0016-transcript-section-notes.md) and [0018](0018-meeting-assistant-tools.md).** The notes 0016 left unexposed are now in the API.

## Consequences

- Shared pages show decisions, open questions, owners and chapters to anyone with the link.
- Meetings processed before [0016](0016-transcript-section-notes.md) have no sections, so their Notes tab shows an empty state, or only their old action items.
- Sources are only as precise as the tool calls: an answer drawn from a meeting's notes cites the meeting without a moment.
- The markdown renderer adds about 180 kB gzipped to the chunk loaded with meeting pages and the chat.
- Changing a tool's output shape now also means updating how the web app reads sources.
