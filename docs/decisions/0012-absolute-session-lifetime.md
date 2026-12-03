# 0011. Sessions expire 7 days after sign-in

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Better Auth sessions default to a 7-day sliding window: once a session is older than `updateAge` (1 day), any request pushes `expiresAt` forward by another 7 days. An active user is never signed out, so a stolen or forgotten session stays valid indefinitely.

## Decision

Set `session.expiresIn` to 7 days and `session.disableSessionRefresh: true` in `apps/server/src/auth.ts`. A session's `expiresAt` is fixed at sign-in, and the user must sign in again after 7 days regardless of activity. We keep this until we introduce a worker to auto sync calendar watch

## Consequences

- Every session has a hard upper bound on its lifetime.
- Active users are signed out weekly and must re-authenticate with Google.
- Existing sessions keep their current `expiresAt`; the policy applies fully once they lapse.
