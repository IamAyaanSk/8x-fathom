// TODO: move to relevant apps

import { Prisma, prisma, type BaasBotStatus } from '@repo/db'
import { MEETING_CAPTURE_LEAD_MS } from '@repo/shared-utils/constants'

import { DISPATCH_BATCH_SIZE, DISPATCH_LEASE_MS } from './constants.js'
import { DispatchError } from './errors.js'
import { createMeetingBaasClient } from './meeting-baas-client.js'

/** createBot statuses that mean the meeting itself can't be joined. */
const _INVALID_MEETING_STATUS_CODES = new Set([400, 422])

type DispatchApiKeys = {
  meetingBaasApiKey: string
  transcriptionApiKey: string
}

type DispatchResult = {
  meetingId: string
  baasBotId: string
  baasStatus: BaasBotStatus | null
}

type DispatchDueResult = {
  dispatchedCount: number
  errors: { meetingId: string; message: string }[]
}

type LockedMeetingRow = {
  id: string
  meetingUrl: string
  userName: string
  startTime: Date
  baasBotId: string | null
  baasStatus: BaasBotStatus | null
  baasStatusCode: string | null
  baasStatusUpdatedAt: Date | null
}

type ClaimedMeeting = LockedMeetingRow & { leaseExpiresAt: Date }

type DispatchBotForMeetingParams = {
  meetingId: string
  userId: string
} & DispatchApiKeys

type DispatchDueMeetingsParams = {
  excludedUserEmail?: string
} & DispatchApiKeys

/** A specific meeting (manual capture), or the next due one (worker sweep). */
type LockTarget =
  | { kind: 'meeting'; meetingId: string; userId: string }
  | {
      kind: 'next-due'
      dueBy: Date
      attemptedIds: string[]
      excludedUserEmail?: string
    }

/**
 * The single rule for "this meeting may get a new bot". A claim sets
 * baasStatus = 'joining' with no bot id yet; if its lease expires before the
 * bot id is saved (dispatcher crashed), the meeting becomes eligible again.
 * A failed join is only retried by the user (manual capture): the worker
 * never sends another bot, since rejected bots are billed and keep asking
 * the host to admit them.
 */
function _eligibleForNewBotSql(target: LockTarget) {
  const retryFailedSql =
    target.kind === 'meeting'
      ? Prisma.sql`OR m."baasStatus" = 'failed'::"BaasBotStatus"`
      : Prisma.empty

  return Prisma.sql`
    AND m."deletedAt" IS NULL
    AND m."recordingStartedAt" IS NULL
    AND m."processingStatus" = 'idle'::"ProcessingStatus"
    AND (
      m."processingLeaseExpiresAt" IS NULL
      OR m."processingLeaseExpiresAt" < NOW()
    )
    AND (
      m."baasStatus" IS NULL
      OR (m."baasStatus" = 'joining'::"BaasBotStatus" AND m."baasBotId" IS NULL)
      ${retryFailedSql}
    )
  `
}

function _assertCaptureWindow(meeting: LockedMeetingRow, nowMs: number) {
  const startMs = meeting.startTime.getTime()
  if (nowMs >= startMs - MEETING_CAPTURE_LEAD_MS && nowMs < startMs) {
    throw new DispatchError(
      409,
      'Capture is unavailable while the bot is scheduled to join soon',
      meeting.id
    )
  }
}

function _lockTargetSql(target: LockTarget) {
  if (target.kind === 'meeting') {
    return Prisma.sql`
      AND m.id = ${target.meetingId}
      AND m."userId" = ${target.userId}
    `
  }

  const excludedUserFilter = target.excludedUserEmail
    ? Prisma.sql`AND LOWER(u.email) <> LOWER(${target.excludedUserEmail})`
    : Prisma.empty

  return Prisma.sql`
    AND m."startTime" <= ${target.dueBy}
    AND NOT (m.id = ANY(${target.attemptedIds}::text[]))
    ${excludedUserFilter}
  `
}

/** Locks the earliest eligible meeting matching the target, skipping rows other dispatchers hold. */
async function _lockEligibleMeeting(
  tx: Prisma.TransactionClient,
  target: LockTarget,
  now: Date
): Promise<LockedMeetingRow | null> {
  const rows = await tx.$queryRaw<LockedMeetingRow[]>`
    SELECT
      m.id,
      m."meetingUrl" AS "meetingUrl",
      m."startTime" AS "startTime",
      m."baasBotId" AS "baasBotId",
      m."baasStatus" AS "baasStatus",
      m."baasStatusCode" AS "baasStatusCode",
      m."baasStatusUpdatedAt" AS "baasStatusUpdatedAt",
      u.name AS "userName"
    FROM meeting m
    INNER JOIN "user" u ON u.id = m."userId"
    WHERE m."endTime" > ${now}
      ${_eligibleForNewBotSql(target)}
      ${_lockTargetSql(target)}
    ORDER BY m."startTime" ASC
    LIMIT 1
    FOR UPDATE OF m SKIP LOCKED
  `

  return rows[0] ?? null
}

/** Marks a locked row as being dispatched, so the lock can be released. */
async function _claim(
  tx: Prisma.TransactionClient,
  row: LockedMeetingRow
): Promise<ClaimedMeeting> {
  const leaseExpiresAt = new Date(Date.now() + DISPATCH_LEASE_MS)
  await tx.meeting.update({
    where: { id: row.id },
    data: {
      baasBotId: null,
      baasStatus: 'joining',
      baasStatusCode: null,
      baasStatusUpdatedAt: new Date(),
      processingLeaseExpiresAt: leaseExpiresAt
    }
  })
  return { ...row, leaseExpiresAt }
}

/**
 * Creates the bot for a claimed meeting. Runs outside any transaction: the
 * lease, not a row lock, keeps other dispatchers away during the API call.
 */
async function _createBotForClaim(
  claim: ClaimedMeeting,
  keys: DispatchApiKeys
): Promise<DispatchResult> {
  // A soft deleted meeting is no longer ours: its claim must not be undone,
  // failed or saved onto (ADR 0011).
  const ownClaim = {
    id: claim.id,
    deletedAt: null,
    baasBotId: null,
    processingLeaseExpiresAt: claim.leaseExpiresAt
  }

  const client = createMeetingBaasClient(keys.meetingBaasApiKey)
  const createResult = await client.createBot({
    meeting_url: claim.meetingUrl,
    bot_name: `${claim.userName}'s 8x Notetaker`,
    transcription_enabled: true,
    allow_multiple_bots: false,
    timeout_config: {
      silence_timeout: 300,
      no_one_joined_timeout: 120,
      waiting_room_timeout: 200
    },
    extra: { meetingId: claim.id },
    entry_message: `I am 8x Notetaker responsible to record this call and take notes 😉`,
    transcription_config: {
      provider: 'deepgram',
      api_key: keys.transcriptionApiKey,
      custom_params: {
        detect_language: true
      }
    }
  })

  if (!createResult.success) {
    // 400/422 means the meeting itself is invalid (e.g. a bad link): retrying
    // every tick would fail the same way. Anything else may pass next time.
    if (_INVALID_MEETING_STATUS_CODES.has(createResult.statusCode)) {
      await prisma.meeting.updateMany({
        where: ownClaim,
        data: {
          baasStatus: 'failed',
          baasStatusCode: `create_bot_${createResult.statusCode}`,
          baasStatusUpdatedAt: new Date(),
          processingLeaseExpiresAt: null
        }
      })
    } else {
      await prisma.meeting.updateMany({
        where: ownClaim,
        data: {
          baasBotId: claim.baasBotId,
          baasStatus: claim.baasStatus,
          baasStatusCode: claim.baasStatusCode,
          baasStatusUpdatedAt: claim.baasStatusUpdatedAt,
          processingLeaseExpiresAt: null
        }
      })
    }
    throw new DispatchError(
      createResult.statusCode >= 500 ? 502 : 400,
      createResult.message || createResult.error,
      claim.id
    )
  }

  const botId = createResult.data.bot_id

  // baasStatus is left alone: webhooks may already have advanced it. A bot
  // that already failed or completed is not saved.
  const saved = await prisma.meeting.updateMany({
    where: {
      baasStatus: { notIn: ['failed', 'completed'] },
      ...ownClaim
    },
    data: { baasBotId: botId, processingLeaseExpiresAt: null }
  })

  if (saved.count === 0) {
    // Meeting was (soft) deleted, the lease expired and was re-claimed, or
    // the bot already finished. In the last case release the lease, so the
    // user can retry right away.
    await prisma.meeting.updateMany({
      where: ownClaim,
      data: { processingLeaseExpiresAt: null }
    })
    await client.leaveBot({ bot_id: botId })
    throw new DispatchError(409, 'Meeting changed during dispatch', claim.id)
  }

  const meeting = await prisma.meeting.findUnique({
    where: { id: claim.id },
    select: { baasStatus: true }
  })

  return {
    meetingId: claim.id,
    baasBotId: botId,
    baasStatus: meeting?.baasStatus ?? 'joining'
  }
}

/** Says why a meeting could not be claimed, or returns its active bot. */
async function _explainUnclaimable(
  params: DispatchBotForMeetingParams,
  now: Date
): Promise<DispatchResult> {
  const row = await prisma.meeting.findFirst({
    where: { deletedAt: null, id: params.meetingId, userId: params.userId },
    select: {
      id: true,
      baasBotId: true,
      baasStatus: true,
      endTime: true,
      processingLeaseExpiresAt: true
    }
  })

  if (!row) {
    throw new DispatchError(404, 'Meeting not found', params.meetingId)
  }
  if (row.baasBotId && row.baasStatus !== 'failed') {
    return {
      meetingId: row.id,
      baasBotId: row.baasBotId,
      baasStatus: row.baasStatus
    }
  }
  if (row.endTime.getTime() <= now.getTime()) {
    throw new DispatchError(409, 'Meeting has ended', row.id)
  }
  if (
    !row.baasBotId &&
    row.processingLeaseExpiresAt &&
    row.processingLeaseExpiresAt.getTime() > now.getTime()
  ) {
    throw new DispatchError(409, 'A bot is already being dispatched', row.id)
  }
  throw new DispatchError(409, 'Meeting cannot be captured right now', row.id)
}

/**
 * User-initiated capture: send a bot to one meeting now.
 * Idempotent: returns the existing bot if one is already active.
 */
async function dispatchBotForMeeting(
  params: DispatchBotForMeetingParams
): Promise<DispatchResult> {
  const now = new Date()

  const claim = await prisma.$transaction(async (tx) => {
    const locked = await _lockEligibleMeeting(
      tx,
      { kind: 'meeting', meetingId: params.meetingId, userId: params.userId },
      now
    )
    if (!locked) {
      return null
    }
    // A failed join may be retried at any time; otherwise leave the
    // pre-start window to the scheduled dispatcher.
    if (locked.baasStatus !== 'failed') {
      _assertCaptureWindow(locked, now.getTime())
    }
    return _claim(tx, locked)
  })

  if (!claim) {
    return _explainUnclaimable(params, now)
  }

  return _createBotForClaim(claim, params)
}

/** Worker sweep: dispatch bots for meetings starting within the lead window. */
async function dispatchDueMeetings(
  params: DispatchDueMeetingsParams
): Promise<DispatchDueResult> {
  const now = new Date()
  const dueBy = new Date(now.getTime() + MEETING_CAPTURE_LEAD_MS)
  const errors: DispatchDueResult['errors'] = []
  const attemptedIds: string[] = []
  let dispatchedCount = 0

  for (let attempt = 0; attempt < DISPATCH_BATCH_SIZE; attempt += 1) {
    const claim = await prisma.$transaction(async (tx) => {
      const locked = await _lockEligibleMeeting(
        tx,
        {
          kind: 'next-due',
          dueBy,
          attemptedIds,
          excludedUserEmail: params.excludedUserEmail
        },
        now
      )
      return locked ? _claim(tx, locked) : null
    })

    // Nothing left this tick: every due meeting is dispatched, being
    // dispatched by another worker, or was already attempted above.
    if (!claim) {
      break
    }
    // A failed dispatch releases its claim; don't retry it in this tick.
    attemptedIds.push(claim.id)

    try {
      await _createBotForClaim(claim, params)
      dispatchedCount += 1
    } catch (error) {
      errors.push({
        meetingId: claim.id,
        message: error instanceof Error ? error.message : 'Unknown error'
      })
    }
  }

  return { dispatchedCount, errors }
}

export { dispatchBotForMeeting, dispatchDueMeetings, DispatchError }
export type { DispatchDueResult, DispatchResult }
