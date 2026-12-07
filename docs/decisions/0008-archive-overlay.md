# 0008. Archive overlay after shutdown

- **Status:** Superseded by [0020](0020-archive-overlay-removed.md)
- **Date:** 2026-11-20

## Context

The backend and bots were shut down to save costs, but the web app stays up as a portfolio piece.

## Decision

The web app always shows a dismissible "no longer live" overlay (`apps/web/src/components/layout/archive-overlay.tsx`) that links to a demo video.

## Consequences

Remove or gate this overlay when the backend is redeployed.
