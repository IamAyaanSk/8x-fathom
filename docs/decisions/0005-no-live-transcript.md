# 0005. No live transcript; web-based in-call companion

- **Status:** Accepted
- **Date:** 2026-09-15

## Context

Live transcription needs streaming infrastructure. A desktop app is out of reach for the team.

## Decision

- During a call the web app shows the bot status, elapsed recording time, highlights and a scratchpad, all keyed by `timestampSec`.
- The transcript appears only after `bot.completed`.

## Consequences

- Highlights and notes align with the recording through timestamps, not transcript positions.
