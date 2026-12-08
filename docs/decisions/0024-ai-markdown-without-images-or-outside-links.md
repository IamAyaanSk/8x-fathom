# 0024. AI markdown renders no images and no links outside the app

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

Summaries and assistant answers are markdown written by a model from meeting titles and transcripts. Outsiders control both: anyone can send a calendar invite with a crafted title, and anything said in a call lands in the transcript. The assistant can read every meeting of its user. Streamdown renders images and links to any host by default, so injected text could make the assistant write an image whose URL carries meeting data. The browser would send it to that host as soon as the answer rendered, without a click. A prompt rule against this is not a control.

## Decision

- `MeetingMarkdown`, the one renderer for AI markdown (summary panel, assistant answers, share page), renders no images, from markdown or raw HTML.
- It renders a link only when it resolves to the app's own origin. Any other link shows as plain text.
- Both overrides are applied after the caller's `components`, so no caller can turn them back on.
- Streamdown's own hardening still blocks `javascript:` links, and its sanitizer still strips other raw HTML.

## Consequences

- Rendering AI output sends no requests to outside hosts.
- Answers and summaries cannot show images or working outside links, even legitimate ones. The model is told not to write them.
- Moment links in answers are unaffected: they are built by the app from `m:ss` code spans, not by markdown links.
