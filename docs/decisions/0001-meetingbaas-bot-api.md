# 0001. MeetingBaas v2 Bot API for capture

- **Status:** Accepted
- **Date:** 2026-09-15

## Context

Joining Meet/Zoom/Teams calls and recording them is a product in itself. We need recording, transcription, chat and participants without building a bot.

## Decision

- Use the MeetingBaas **v2 Bot API** only (`@meeting-baas/sdk`): `createBot`, `getBotStatus`, `getBotDetails`, `leaveBot`.
- Transcription runs through MeetingBaas with Deepgram.
- Do **not** use MeetingBaas calendar APIs. Calendar ingestion is ours ([0003](0003-calendar-ingestion.md)).
- Do **not** use MeetingBaas BYO storage, because it breaks transcription. `bot.completed` gives us signed URLs, and the worker copies them into **our R2**.
- Inbound webhooks are verified with Svix.

## Consequences

- Signed URLs expire, so the import must run promptly (`processingStatus: importing`).
- Status reaches us by webhook. The worker's `reconcile-bot-status` polls as a fallback.
