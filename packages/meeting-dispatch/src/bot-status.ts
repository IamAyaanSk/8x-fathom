import { prisma, type Prisma } from '@repo/db'
import {
  getBaasStatusPredecessors,
  isBaasLiveStatus,
  isParticipantBot,
  mapBaasStatusCode
} from '@repo/shared-utils/meeting'
import type {
  BaasSignedArtifactUrls,
  BaasStatusToProcess,
  MeetingBaasParticipant
} from '@repo/shared-validations/meeting'

/*
 * The only writers of a meeting's bot status after dispatch. Each one is a
 * single conditional UPDATE (compare-and-set), so duplicate, late and
 * out-of-order MeetingBaas events change nothing. None of them writes
 * baasBotId: only dispatch saves it.
 */

type ApplyBotStatusChangeParams = {
  meetingId: string
  botId: string
  code: string
  recordingStartedAt?: Date | null
}

type MarkBotCompletedParams = {
  meetingId: string
  botId: string
  artifacts: BaasSignedArtifactUrls
  participants: MeetingBaasParticipant[]
}

type MarkBotFailedParams = {
  meetingId: string
  botId: string
  code: string
}

/**
 * The meeting belongs to this bot, or is in the dispatch window before its
 * bot id is saved (ADR 0010).
 */
function _botGuard(botId: string): Prisma.MeetingWhereInput {
  return { OR: [{ baasBotId: botId }, { baasBotId: null }] }
}

/** Statuses only move forward; null means no status was received yet. */
function _fromStates(target: BaasStatusToProcess): Prisma.MeetingWhereInput {
  return {
    OR: [
      { baasStatus: null },
      { baasStatus: { in: getBaasStatusPredecessors(target) } }
    ]
  }
}

/**
 * The meeting a MeetingBaas event is about: the one holding this bot, or the
 * one named in the bot's `extra` while it has no bot id yet.
 */
async function findMeetingForBot(
  botId: string,
  extraMeetingId?: string
): Promise<{ id: string } | null> {
  return prisma.meeting.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { baasBotId: botId },
        ...(extraMeetingId ? [{ id: extraMeetingId, baasBotId: null }] : [])
      ]
    },
    select: { id: true }
  })
}

/**
 * Moves a live bot forward to the status the code maps to. Codes that don't
 * map to a live status are ignored. Returns whether the status changed.
 */
async function applyBotStatusChange({
  meetingId,
  botId,
  code,
  recordingStartedAt
}: ApplyBotStatusChangeParams): Promise<boolean> {
  const status = mapBaasStatusCode(code)
  if (!status || !isBaasLiveStatus(status)) {
    return false
  }

  const updated = await prisma.meeting.updateMany({
    where: {
      id: meetingId,
      deletedAt: null,
      AND: [_botGuard(botId), _fromStates(status)]
    },
    data: { baasStatus: status, baasStatusCode: code }
  })

  // Write-once, so later events can't shift transcript offsets.
  if (code === 'in_call_recording' && recordingStartedAt) {
    await prisma.meeting.updateMany({
      where: {
        id: meetingId,
        deletedAt: null,
        recordingStartedAt: null,
        ..._botGuard(botId)
      },
      data: { recordingStartedAt }
    })
  }

  return updated.count > 0
}

/**
 * Completes the bot and queues the import in one write, then stores the
 * participants. A duplicate or late completion matches no row and is a no-op.
 */
async function markBotCompleted({
  meetingId,
  botId,
  artifacts,
  participants
}: MarkBotCompletedParams): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const updated = await tx.meeting.updateMany({
      where: {
        id: meetingId,
        deletedAt: null,
        processingStatus: 'idle',
        AND: [_botGuard(botId), _fromStates('completed')]
      },
      data: {
        baasStatus: 'completed',
        baasStatusCode: 'completed',
        processingStatus: 'importing',
        processingAttempts: 0,
        processingError: null,
        baasSignedArtifactUrls: artifacts
      }
    })

    if (updated.count === 0) {
      return false
    }

    const humans = participants.filter(
      (participant) => !isParticipantBot(participant.name)
    )
    if (humans.length > 0) {
      await tx.meetingParticipant.createMany({
        data: humans.map((participant) => ({
          meetingId,
          name: participant.name,
          baasUserId: participant.id,
          displayName: participant.display_name,
          profilePicture: participant.profile_picture
        }))
      })
    }

    return true
  })
}

/** Fails a live bot. A late failure after completion matches no row. */
async function markBotFailed({
  meetingId,
  botId,
  code
}: MarkBotFailedParams): Promise<boolean> {
  const updated = await prisma.meeting.updateMany({
    where: {
      id: meetingId,
      deletedAt: null,
      AND: [_botGuard(botId), _fromStates('failed')]
    },
    data: { baasStatus: 'failed', baasStatusCode: code }
  })

  return updated.count > 0
}

export {
  applyBotStatusChange,
  findMeetingForBot,
  markBotCompleted,
  markBotFailed
}
export type {
  ApplyBotStatusChangeParams,
  MarkBotCompletedParams,
  MarkBotFailedParams
}
