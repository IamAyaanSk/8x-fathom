# 0011. Meetings are soft deleted

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Calendar sync deletes a `Meeting` when its Google event leaves the sync window's results. A hard delete cascades to every child row and drops the `*R2Key` columns, so any objects already in R2 are orphaned with nothing pointing at them. It also loses the meeting for good, even if the event is restored in Google moments later.

## Decision

`Meeting.deletedAt DateTime?` marks a deleted meeting; `null` means active. Calendar sync sets it instead of deleting, and also clears `baasBotId` / `baasStatus`, since only meetings whose bot has not started recording are removed and that bot is told to leave. If the event reappears, the sync upsert sets `deletedAt` back to `null` and the meeting returns idle and dispatchable.

Every query that serves meetings filters `deletedAt: null` (raw SQL: `m."deletedAt" IS NULL`): list, detail, share, assistant and RAG reads, the MeetingBaas webhook lookup, bot dispatch eligibility and the save of a dispatched bot id, the worker claim queries, and `reconcile-bot-status`. Writes by primary key that follow a filtered read are not filtered again.

Calendar sync is the only path that soft deletes. There is no user-facing delete.

## Consequences

- Deleted meetings keep their rows, children and R2 keys. Purging them (and their R2 objects) is a separate, explicit job if it is ever needed.
- Every new meeting query must remember the `deletedAt` filter; there is no global Prisma extension doing it implicitly, so raw SQL and Prisma reads behave the same.
- `@@unique([googleEventId, userId])` still covers deleted rows, which is what lets a restored event revive its old meeting instead of creating a duplicate.
- `User` deletion still hard-deletes meetings through the cascade.
- A deleted meeting does not record which bot it had. Webhooks for that bot no longer match it, by bot id or by deleted row.
