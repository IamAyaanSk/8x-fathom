# 0009. Meeting uniqueness is per user and event

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

`Meeting.googleEventId` was globally unique. A Google Calendar event ID is the same for every attendee of a shared event. When two users of the app attend the same event, the second user's sync collided with the first user's row. The upsert was scoped by `userId`, but the database constraint was not.

`CalendarWatch.syncToken` was never used by the sync, which always lists the full window. It was dropped in the same migration.

## Decision

Replace the global unique on `googleEventId` with a composite unique `(googleEventId, userId)`. Each attendee owns an independent `Meeting` row with its own bot, recording and summary. Upserts and deletes address rows through `googleEventId_userId`.

## Consequences

- Several users can track the same calendar event without conflicts.
- One shared event can dispatch one bot per attendee. Bot deduplication across users is out of scope.
- The new constraint is looser than the old one, so the migration cannot fail on existing data.
- Lookups by `googleEventId` alone are no longer unique. Always include `userId`.
