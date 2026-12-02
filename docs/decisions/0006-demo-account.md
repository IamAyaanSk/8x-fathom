# 0006. Read-only demo account

- **Status:** Accepted
- **Date:** 2026-09-26

## Context

Reviewers need to explore the product without connecting a Google Calendar or joining a real call.

## Decision

- One email/password user (`DEMO_USER_EMAIL`), seeded with `scripts/copy-demo-seed.ts`.
- The server fakes calendar status and sync for this user and returns 403 on mutations (capture, summary generate, assistant, action items).
- Every worker task excludes the demo user's meetings.

## Consequences

- Every new mutation or worker task must apply the demo guard (`isDemoUserEmail`, `excludedUserEmail`).
