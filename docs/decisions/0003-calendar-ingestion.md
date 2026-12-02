# 0003. Calendar ingestion via Google watch + Better Auth plugin

- **Status:** Accepted
- **Date:** 2026-09-15

## Context

Bots must be dispatched for upcoming meetings without user action. Locally there is no public HTTPS URL for push notifications.

## Decision

- Google `events.watch` posts to a Better Auth plugin endpoint: `/api/auth/calendar/webhook` (`apps/server/src/auth/plugins/calendar.ts`).
- A ping, **Sync now**, or a list-page load triggers a sync. The sync lists a 2-day window and upserts a `Meeting` only for events that have a meeting URL.
- Events that are cancelled or lose their URL delete pre-dispatch rows. A bot that is still joining is told to leave.

## Consequences

- The sync is a full window list. `CalendarWatch.syncToken` exists but is unused.
- Watches are renewed only on sync or OAuth callback; no cron renews them.
