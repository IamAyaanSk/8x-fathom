# 0020. The archive overlay is removed

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

[0008](0008-archive-overlay.md) put a "no longer live" overlay over the web app while the backend was shut down, and said to remove it once the backend was redeployed. The backend is running again.

## Decision

The overlay is gone, and Google and demo sign-in work again (commit `5de841b`). The web app has no archived mode.

**Supersedes [0008](0008-archive-overlay.md).**

## Consequences

- Visitors reach the landing page and can sign in.
- Shutting the backend down again needs a new decision on what the web app shows.
