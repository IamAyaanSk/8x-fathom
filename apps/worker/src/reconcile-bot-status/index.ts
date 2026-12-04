import { prisma, type Prisma } from '@repo/db'
import {
  applyBotStatusChange,
  createMeetingBaasClient,
  getBotArtifacts,
  markBotCompleted,
  markBotFailed,
  type MeetingBaasClient
} from '@repo/meeting-dispatch'
import { parseValidDate } from '@repo/shared-utils/date'
import { isBaasLiveStatus, mapBaasStatusCode } from '@repo/shared-utils/meeting'
import { BAAS_LIVE_STATUSES } from '@repo/shared-validations/meeting'

import { env } from '#src/env'
import {
  BOT_STALE_AFTER_END_MS,
  RECONCILE_BOT_STATUS_BATCH_SIZE,
  RECONCILE_FAILURE_SETTLE_MS,
  RECONCILE_QUIET_MS
} from '#src/reconcile-bot-status/constants'

type ReconcileMeetingParams = {
  client: MeetingBaasClient
  meetingId: string
  botId: string
  now: Date
}

function _excludeDemoUser(): Prisma.MeetingWhereInput {
  if (!env.DEMO_USER_EMAIL) {
    return {}
  }
  return {
    user: { email: { not: env.DEMO_USER_EMAIL, mode: 'insensitive' } }
  }
}

/**
 * Closes live bots that can no longer progress: an abandoned dispatch claim
 * (no bot id) on an ended meeting, or any live bot a day after the meeting
 * ended (a lost final webhook, a transcription that never finished).
 */
async function _closeStaleBots(now: Date) {
  const staleBefore = new Date(now.getTime() - BOT_STALE_AFTER_END_MS)

  const closed = await prisma.meeting.updateMany({
    where: {
      deletedAt: null,
      ..._excludeDemoUser(),
      processingStatus: 'idle',
      baasStatus: { in: [...BAAS_LIVE_STATUSES] },
      AND: [
        {
          OR: [
            { processingLeaseExpiresAt: null },
            { processingLeaseExpiresAt: { lt: now } }
          ]
        },
        {
          OR: [
            { baasBotId: null, baasStatus: 'joining', endTime: { lt: now } },
            { endTime: { lt: staleBefore } }
          ]
        }
      ]
    },
    data: {
      baasStatus: 'failed',
      baasStatusCode: 'stale',
      baasStatusUpdatedAt: now
    }
  })

  if (closed.count > 0) {
    console.log(`Closed ${closed.count} stale bot(s)`)
  }
}

async function _markChecked(meetingId: string, now: Date) {
  await prisma.meeting.updateMany({
    where: { id: meetingId },
    data: { baasCheckedAt: now }
  })
}

async function _completeFromPoll({
  client,
  meetingId,
  botId
}: ReconcileMeetingParams): Promise<boolean> {
  const result = await getBotArtifacts(client, botId)
  if (!result.success) {
    console.error(
      `Failed to get bot details for ${meetingId}: ${result.message}`
    )
    return false
  }

  return markBotCompleted({
    meetingId,
    botId,
    artifacts: result.data.artifacts,
    participants: result.data.participants
  })
}

/** Polls one bot and applies its status. Returns whether the meeting changed. */
async function _reconcileMeeting(
  params: ReconcileMeetingParams
): Promise<boolean> {
  const { client, meetingId, botId, now } = params

  await _markChecked(meetingId, now)

  const result = await client.getBotStatus({ bot_id: botId })
  if (!result.success) {
    console.error(
      `Bot status poll failed for ${meetingId}: ${result.message || result.error}`
    )
    return false
  }

  const { status: code, transcription_status, updated_at } = result.data
  const status = mapBaasStatusCode(code)

  if (!status) {
    console.warn(`Unknown MeetingBaas status code "${code}" for ${botId}`)
    return false
  }

  if (isBaasLiveStatus(status)) {
    return applyBotStatusChange({
      meetingId,
      botId,
      status,
      code,
      recordingStartedAt: parseValidDate(updated_at)
    })
  }

  if (status === 'completed') {
    if (transcription_status !== 'done' && transcription_status !== 'error') {
      return false
    }
    return _completeFromPoll(params)
  }

  // A failure code may still be followed by retrying: wait until it settles.
  const statusUpdatedAt = parseValidDate(updated_at)
  if (
    !statusUpdatedAt ||
    now.getTime() - statusUpdatedAt.getTime() < RECONCILE_FAILURE_SETTLE_MS
  ) {
    return false
  }
  return markBotFailed({ meetingId, botId, code })
}

/**
 * Fallback for lost webhooks: closes stale bots, then polls the least
 * recently checked live bots whose webhooks have gone quiet.
 */
async function reconcileBotStatus() {
  try {
    const now = new Date()

    await _closeStaleBots(now)

    const meetings = await prisma.meeting.findMany({
      where: {
        deletedAt: null,
        ..._excludeDemoUser(),
        baasBotId: { not: null },
        baasStatus: { in: [...BAAS_LIVE_STATUSES] },
        endTime: { gt: new Date(now.getTime() - BOT_STALE_AFTER_END_MS) },
        // No stamp means no known status time: treat it as quiet.
        OR: [
          { baasStatusUpdatedAt: null },
          {
            baasStatusUpdatedAt: {
              lt: new Date(now.getTime() - RECONCILE_QUIET_MS)
            }
          }
        ]
      },
      select: { id: true, baasBotId: true },
      orderBy: { baasCheckedAt: { sort: 'asc', nulls: 'first' } },
      take: RECONCILE_BOT_STATUS_BATCH_SIZE
    })

    if (meetings.length === 0) {
      return
    }

    const client = createMeetingBaasClient(env.MEETINGBAAS_API_KEY)
    let updatedCount = 0

    for (const meeting of meetings) {
      if (!meeting.baasBotId) {
        continue
      }
      try {
        const changed = await _reconcileMeeting({
          client,
          meetingId: meeting.id,
          botId: meeting.baasBotId,
          now
        })
        if (changed) {
          updatedCount += 1
        }
      } catch (error) {
        console.error('Error reconciling bot status', meeting.id, error)
      }
    }

    console.log(
      `Status poll checked ${meetings.length} meeting(s), updated ${updatedCount}`
    )
  } catch (error) {
    console.error('Status poll failed', error)
  }
}

export { reconcileBotStatus }
