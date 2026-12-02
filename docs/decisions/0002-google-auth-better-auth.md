# 0002. Google sign-in via Better Auth

- **Status:** Accepted
- **Date:** 2026-09-15

## Context

The product needs the user's Google Calendar, so a Google account is a prerequisite anyway.

## Decision

- Sign-in is Google-only through Better Auth (Prisma adapter, mounted on Express before `express.json()`).
- Calendar access is an incremental scope (`calendar.events.readonly`) requested with `linkSocial` after login.
- `accessType: 'offline'` + consent prompt, so we keep a refresh token for server-side Calendar calls.
- Exception: email/password is enabled with sign-up disabled, only for the demo account ([0006](0006-demo-account.md)).

## Consequences

- No password reset or verification flows to build.
- Every Calendar call goes through `auth.api.getAccessToken({ providerId: 'google' })`.
