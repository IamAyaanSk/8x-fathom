# 0030. Fathom AI has a daily request limit

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Two user actions call the production LLM on demand ([0027](0027-glm-5-3-flash-in-production.md)): an Ask Fathom message, which runs an agent with up to six tool steps ([0018](0018-meeting-assistant-tools.md)), and Recreate summary. Nothing capped how often a user could do either, so one account could run up the model bill without bound.

## Decision

- Each user may make `AI_DAILY_REQUEST_LIMIT` (7) Fathom AI requests per UTC day, defined in `api-contract` (`v1/meeting/ai-usage`). Ask Fathom messages and summary recreations draw from the same pool. Processing a new meeting in the worker does not count.
- Counts live in `ai_daily_usage`, one row per user and UTC day. `claimAiRequest` in the server's `services/ai-usage` claims one with a single `INSERT … ON CONFLICT DO UPDATE … WHERE "requestCount" < limit`, so parallel requests cannot pass the limit together. Past the limit the endpoint answers 429.
- A request is counted only after it passes validation and the endpoint's own checks, just before the model runs. Regenerate and Retry in the chat are requests too, so they count.
- `GET /api/v1/meetings/ai-usage` returns `{ limit, used, resetsAt }`. The web refetches it after every chat request and summary recreation ends. Once the limit is used, the chat disables its composer, starter questions and regenerate, and the recreate dialog disables its submit button. Both say to contact ayaan.dev for more and give the reset time in the user's clock.

## Consequences

- LLM cost per user per day is bounded.
- The day is UTC, not the user's time zone: the browser sends the zone, so using it would let a user reset early by changing it. The reset can fall mid-day locally; the UI shows when.
- A user who spends the pool on chat cannot recreate a summary that day, and the reverse.
- Raising the limit for one user needs a code change. Per-user limits would need a column on `user` or a separate table.
- Old usage rows are never deleted. They are small; prune them if the table grows.
