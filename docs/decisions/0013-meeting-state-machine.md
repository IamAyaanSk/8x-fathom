# 0013. Meeting state machine: atomic, forward-only, bounded

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

A meeting's bot status (`baasStatus`) and processing status (`processingStatus`) are written by MeetingBaas webhooks, the status poll, dispatch, calendar cleanup and the workers. MeetingBaas delivers webhooks at least once and in no guaranteed order, and a failure-looking `bot.status_change` can still be followed by `retrying`. Writers used to read, compare in JS, then write, so duplicate and late events could overwrite newer state, and a webhook from an old bot could fail a retried meeting. Some states had no exit, failed joins were retried automatically (each rejected bot is billed), and import and AI processing retried forever without a reason.

## Decision

Both enums keep their six values. New columns: `baasStatusCode`, `baasStatusUpdatedAt`, `baasCheckedAt`, `processingAttempts`, `processingError`.

**Rules**

1. One writer per transition. Each is a single conditional `UPDATE … WHERE <allowed from-states>` (compare-and-set), so duplicates and out-of-order events change 0 rows.
2. The bot only moves forward: `joining → in_waiting_room → in_call_recording → transcribing` (skips allowed). `completed` and `failed` are final; only a user Retry leaves `failed`.
3. A MeetingBaas event only touches its own bot's meeting: the stored `baasBotId` equals the sender, or is null (the dispatch pre-save window of [0010](0010-bot-dispatch-lease.md)). Only dispatch sets `baasBotId` (soft delete clears it).
4. Every non-final state has an exit: MeetingBaas timeouts, then the webhook, then the poll, then the stale sweep; processing has an attempt limit.
5. Retries are bounded with backoff, and every failure stores a reason.

**Bot status** (writers in `@repo/meeting-dispatch` `bot-status.ts`; "live" = joining, in_waiting_room, in_call_recording, transcribing)

| From                                                  | To                                     | Trigger                                                                            |
| ----------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------------------- |
| none, or abandoned claim                              | joining                                | Worker dispatch tick or user Capture                                               |
| failed                                                | joining                                | User Retry only                                                                    |
| joining (own claim)                                   | previous status                        | `createBot` temporary error (anything but 400/422)                                 |
| joining (own claim)                                   | failed (`create_bot_<status>`)         | `createBot` 400/422: the meeting itself is invalid                                 |
| none / live                                           | a later live status                    | `bot.status_change` or the poll                                                    |
| none / live, processing `idle`                        | completed + processing `importing`     | `bot.completed`, or the poll sees `completed` with transcription `done`/`error`    |
| none / live                                           | failed (`baasStatusCode` = error code) | `bot.failed`, or the poll sees a failure code unchanged for 10 min                 |
| live, processing `idle`, lease free                   | failed (`stale`)                       | Stale sweep: no bot id after the meeting ended, or any live bot 24h after it ended |
| none / joining / in_waiting_room / failed, unrecorded | soft deleted                           | Calendar event removed ([0011](0011-meeting-soft-delete.md))                       |

**Code map.** `BAAS_STATUS_CODE_MAP` maps every detailed and simplified MeetingBaas code onto the six statuses (`in_call_not_recording` → `in_waiting_room`). Webhooks only apply live codes from `bot.status_change`; completion and failure come from `bot.completed` and `bot.failed`. Unknown codes are logged and ignored. `recordingStartedAt` is write-once, set only from `in_call_recording`.

**Status time.** Every write of `baasStatus` also sets `baasStatusUpdatedAt`, and clears it when the status is cleared. The poll skips bots whose status changed in the last 10 min (their webhooks are still arriving) using this column, never `updatedAt`, which any write to the meeting bumps.

**Processing status**

| From                 | To                      | Trigger                                                                         |
| -------------------- | ----------------------- | ------------------------------------------------------------------------------- |
| idle                 | importing               | The completion write above (attempts and error reset)                           |
| importing            | pending                 | Transcript (plus video, best-effort chat) copied to R2                          |
| importing            | importing, retry later  | Temporary error; a 403/404 signed URL is refreshed via `getBotDetails` first    |
| importing            | failed                  | No transcript, artifacts deleted, other 4xx, or the attempt limit               |
| pending / processing | processing              | Worker claim every 30s when the lease is null or expired; counts an attempt     |
| processing           | ready                   | One conditional write once summary, action items and embeddings markers are set |
| processing           | processing, retry later | A step failed temporarily                                                       |
| processing           | failed                  | Missing or unparseable transcript, embedding mismatch, or the attempt limit     |

**Retry policy.** After attempt N (1–6) the next one waits 30s, 2m, 10m, 30m, 1h, 2h; the 7th failure is final (about 3h45m in total). The lease doubles as "not before", so one claim rule covers first runs, retries and crash recovery. `processingError` keeps the last reason. Failed processing is final: no reprocess action and no automatic re-queue. Every AI request (LLM and embeddings) times out after 10 min, so a run stays inside its 45 min lease and a second run never repeats billed calls alongside it.

**Manual-only join retry.** The worker never sends a bot to a `failed` meeting. Upcoming lists a meeting until it ends, so the Retry button stays reachable while it runs.

**Client view.** The API sends only the derived `uiPhase` and a coarse `failureReason`, never the raw statuses, status code, bot id or `processingError`. `uiPhase` tells a failed join (`failed_to_join`, retryable) from a bot that failed after recording started (`failed_during_call`, not retryable). `failureReason` maps the known failure codes onto a few user-facing reasons (not admitted, removed, invalid link, sign-in required, timed out); unknown codes send none. Labels come from one table in `@repo/shared-utils`.

**Refines [0010](0010-bot-dispatch-lease.md).** The claim also clears `baasStatusCode`, and undoing it restores the previous code. The bot id is only saved if the claim still holds and the status is not already `failed` or `completed`.

## Consequences

- Duplicate, late and foreign-bot events are harmless no-ops, without locks or JS comparisons.
- No meeting stays live, importing or processing forever, and LLM spend per meeting is bounded.
- A failed join costs the user a click, but no longer bills a new bot every minute.
- A bot that fails after recording started shows "Recording stopped" and offers no Retry, matching dispatch, which never sends a second bot to a recorded meeting.
- A MeetingBaas 409 (a bot for the same link in the last 5 minutes) is still retried every minute by the worker.
- Builds on [0004](0004-postgres-as-queue.md): the meeting row is still the queue.
