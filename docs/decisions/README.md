# Decisions

Architecture Decision Records (ADRs). One file per decision. Records are never edited after acceptance: supersede them with a new one.

New record: copy [template.md](template.md) to `NNNN-kebab-title.md` (next number) and add it below.

| #                                                           | Decision                                               | Status                                                |
| ----------------------------------------------------------- | ------------------------------------------------------ | ----------------------------------------------------- |
| [0001](0001-meetingbaas-bot-api.md)                         | MeetingBaas v2 Bot API; artifacts copied to our R2     | Accepted                                              |
| [0002](0002-google-auth-better-auth.md)                     | Google sign-in via Better Auth                         | Accepted                                              |
| [0003](0003-calendar-ingestion.md)                          | Google Calendar watch via Better Auth plugin           | Accepted                                              |
| [0004](0004-postgres-as-queue.md)                           | Postgres row locks instead of a job queue              | Accepted                                              |
| [0005](0005-no-live-transcript.md)                          | No live transcript; web in-call companion              | Accepted                                              |
| [0006](0006-demo-account.md)                                | Read-only demo account                                 | Accepted                                              |
| [0007](0007-ai-providers.md)                                | Workers AI in prod, LM Studio in dev                   | Accepted                                              |
| [0008](0008-archive-overlay.md)                             | Archive overlay after shutdown                         | Superseded by [0020](0020-archive-overlay-removed.md) |
| [0009](0009-per-user-meeting-uniqueness.md)                 | Meeting uniqueness per user and event                  | Accepted                                              |
| [0010](0010-bot-dispatch-lease.md)                          | Bot dispatch claims a lease, not a held lock           | Accepted                                              |
| [0011](0011-meeting-soft-delete.md)                         | Meetings are soft deleted via `deletedAt`              | Accepted                                              |
| [0012](0012-absolute-session-lifetime.md)                   | Sessions expire 7 days after sign-in                   | Accepted                                              |
| [0013](0013-meeting-state-machine.md)                       | Meeting state machine: atomic, forward-only, bounded   | Accepted                                              |
| [0014](0014-transcript-turns.md)                            | Transcripts stored as turns, without embeddings        | Accepted                                              |
| [0015](0015-transcript-sections.md)                         | Transcript turns split into sections by one LLM call   | Accepted                                              |
| [0016](0016-transcript-section-notes.md)                    | Sections stored with notes written in one LLM call     | Accepted                                              |
| [0017](0017-section-embeddings-and-notes-summary.md)        | Section embeddings; summary written from section notes | Accepted                                              |
| [0018](0018-meeting-assistant-tools.md)                     | Meeting assistant reads notes and turns via five tools | Accepted                                              |
| [0019](0019-drop-retired-pipeline-data.md)                  | Retired pipeline data and code removed                 | Accepted                                              |
| [0020](0020-archive-overlay-removed.md)                     | Archive overlay removed                                | Accepted                                              |
| [0021](0021-meeting-notes-in-the-web-app.md)                | Meeting notes in the web app; answers cite sources     | Accepted                                              |
| [0022](0022-llm-tracing-langfuse.md)                        | AI calls traced in Langfuse Cloud                      | Accepted                                              |
| [0023](0023-self-hosted-theme-fonts.md)                     | Theme fonts self-hosted from @fontsource               | Accepted                                              |
| [0024](0024-ai-markdown-without-images-or-outside-links.md) | AI markdown renders no images and no outside links     | Accepted                                              |
| [0025](0025-assistant-chat-size-limit.md)                   | The assistant chat has a size limit                    | Accepted                                              |
| [0026](0026-ai-output-budgets.md)                           | Every AI call has an output token budget               | Accepted                                              |
| [0027](0027-glm-5-3-flash-in-production.md)                 | GLM-5.3 Flash is the production LLM                    | Accepted                                              |
| [0028](0028-demo-sign-in-hidden.md)                         | Demo sign-in hidden from the login page                | Accepted                                              |
| [0029](0029-landing-demo-video.md)                          | Landing demo video served as static files from Vercel  | Accepted                                              |
| [0030](0030-ai-daily-request-limit.md)                      | Fathom AI has a daily request limit                    | Accepted                                              |
| [0031](0031-landing-walkthrough-youtube.md)                 | Landing walkthrough embedded from YouTube on click     | Accepted                                              |
