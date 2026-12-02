# 0004. Postgres row locks instead of a job queue

- **Status:** Accepted
- **Date:** 2026-09-15

## Context

Background work (dispatch, import, AI processing) needs concurrency safety. A dedicated queue adds infrastructure.

## Decision

- No jobs table and no queue. `Meeting` state (`baasStatus`, `processingStatus`) is the queue.
- Worker cron ticks claim rows with `FOR UPDATE SKIP LOCKED`.
- Long-running steps hold a lease (`processingLeaseExpiresAt`). An expired lease makes the row claimable again.
- Each step is idempotent and records completion markers (`*ExtractedAt`, `*IngestedAt`).

## Consequences

- One worker deploy scales horizontally without double work.
- Retries and observability are hand-rolled per task.
