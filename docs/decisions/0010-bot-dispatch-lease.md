# 0010. Bot dispatch claims a lease, not a held lock

- **Status:** Accepted
- **Date:** 2026-12-03

## Context

Dispatching a bot calls MeetingBaaS. Holding a `FOR UPDATE` row lock and an open transaction across that call ties up a connection for up to two minutes. If the bot is created but the commit fails, the bot is left untracked. The rule for "may get a new bot" also existed twice, in SQL and in `canDispatchNewBot`, and the two disagreed.

## Decision

- Dispatch follows [0004](0004-postgres-as-queue.md): a short transaction locks the row with `FOR UPDATE SKIP LOCKED` and claims it by setting `baasStatus = 'joining'`, clearing `baasBotId` and setting `processingLeaseExpiresAt`. Then it commits.
- MeetingBaaS is called with no transaction open. The bot id is saved only if the claim (id, no bot id, same lease) still holds. Otherwise the bot is told to leave.
- If creation fails, the claim is undone: the previous bot id and status come back and the lease is cleared.
- Dispatch reuses `processingLeaseExpiresAt`. Dispatch only runs while `processingStatus = 'idle'`, and the import and processing leases only apply after that, so the two never overlap.
- Eligibility lives only in the dispatch SQL. A `'joining'` row with no bot id and an expired lease is an abandoned claim and can be claimed again.

## Consequences

- No connection is held during external calls. A dispatcher crash heals itself once the lease expires.
- Webhooks can arrive before the bot id is saved. They match on `extra.meetingId`, and the final save leaves `baasStatus` alone, so their updates are kept.
- While a claim is active the UI shows "Joining…", and a second capture request gets a 409 until the claim resolves.
