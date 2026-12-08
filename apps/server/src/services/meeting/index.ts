import { randomBytes } from 'node:crypto'

import { prisma, type Prisma } from '@repo/db'
import { calendarDurationSec } from '@repo/shared-utils/date'
import type { MeetingDetail } from '@repo/shared-validations/meeting'
import type { calendar_v3 } from 'googleapis'

import { presignR2GetObjectUrl } from '#src/r2-storage'
import { RECORDING_PLAYBACK_PRESIGN_SECONDS } from '#src/services/meeting/constants'

function extractMeetingUrlFromGoogleEvent(event: calendar_v3.Schema$Event) {
  const videoEntry = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === 'video' && entry.uri
  )

  if (videoEntry?.uri) {
    return videoEntry.uri
  }

  if (event.hangoutLink) {
    return event.hangoutLink
  }

  return null
}

async function getMeetingPlaybackUrl(recordingR2Key: string | null) {
  if (!recordingR2Key) {
    return null
  }

  const expiresAt = new Date(
    Date.now() + RECORDING_PLAYBACK_PRESIGN_SECONDS * 1000
  )
  const url = await presignR2GetObjectUrl(
    recordingR2Key,
    RECORDING_PLAYBACK_PRESIGN_SECONDS
  )

  return {
    url,
    expiresAt: expiresAt.toISOString()
  }
}

function createMeetingShareSlug() {
  return randomBytes(16).toString('base64url')
}

/** Meeting fields `getRecordingDurationSec` reads. */
const RECORDING_DURATION_SELECT = {
  startTime: true,
  endTime: true,
  recordingStartedAt: true,
  artifactsImportedAt: true,
  transcriptTurns: {
    select: { endSec: true },
    orderBy: { turnIndex: 'desc' },
    take: 1
  }
} as const satisfies Prisma.MeetingSelect

type RecordingDurationRow = Prisma.MeetingGetPayload<{
  select: typeof RECORDING_DURATION_SELECT
}>

/**
 * Recording length in seconds: the end of the last transcript turn, else the
 * time from recording start to artifact import, else the calendar length.
 */
function getRecordingDurationSec(meeting: RecordingDurationRow) {
  const lastTurnEndSec = Math.round(meeting.transcriptTurns[0]?.endSec ?? 0)
  if (lastTurnEndSec > 0) {
    return lastTurnEndSec
  }

  if (meeting.recordingStartedAt && meeting.artifactsImportedAt) {
    const importedAfterSec = Math.floor(
      (meeting.artifactsImportedAt.getTime() -
        meeting.recordingStartedAt.getTime()) /
        1000
    )
    if (importedAfterSec > 0) {
      return importedAfterSec
    }
  }

  return calendarDurationSec(meeting.startTime, meeting.endTime)
}

/** Decisions and open questions share this shape. */
const _TIMED_NOTE_SELECT = {
  orderBy: [{ timestampSec: 'asc' }, { createdAt: 'asc' }],
  select: { id: true, text: true, timestampSec: true }
} satisfies Prisma.MeetingDecisionFindManyArgs

/** Meeting fields `getMeetingNotes` reads. */
const MEETING_NOTES_SELECT = {
  id: true,
  actionItems: {
    orderBy: [{ timestampSec: 'asc' }, { createdAt: 'asc' }],
    select: {
      id: true,
      owner: true,
      text: true,
      timestampSec: true,
      completed: true
    }
  },
  decisions: _TIMED_NOTE_SELECT,
  openQuestions: _TIMED_NOTE_SELECT,
  sections: {
    orderBy: { sectionIndex: 'asc' },
    select: {
      id: true,
      title: true,
      gist: true,
      type: true,
      summary: true,
      startTurnIndex: true,
      endTurnIndex: true
    }
  }
} as const satisfies Prisma.MeetingSelect

type MeetingNotesRow = Prisma.MeetingGetPayload<{
  select: typeof MEETING_NOTES_SELECT
}>

type MeetingNotes = Pick<
  MeetingDetail,
  'actionItems' | 'decisions' | 'openQuestions' | 'sections'
>

/**
 * The meeting's action items, decisions, open questions and sections. Each
 * section is timed from the start of its first turn to the end of its last.
 */
async function getMeetingNotes(
  meeting: MeetingNotesRow
): Promise<MeetingNotes> {
  const turnIndexes = meeting.sections.flatMap((section) => [
    section.startTurnIndex,
    section.endTurnIndex
  ])
  const turns =
    turnIndexes.length === 0
      ? []
      : await prisma.transcriptTurn.findMany({
          where: { meetingId: meeting.id, turnIndex: { in: turnIndexes } },
          select: { turnIndex: true, startSec: true, endSec: true }
        })
  const turnsByIndex = new Map(turns.map((turn) => [turn.turnIndex, turn]))

  const sections = meeting.sections.flatMap(
    ({ startTurnIndex, endTurnIndex, ...section }) => {
      const startTurn = turnsByIndex.get(startTurnIndex)
      const endTurn = turnsByIndex.get(endTurnIndex)
      if (!startTurn || !endTurn) {
        return []
      }

      return [
        {
          ...section,
          startSec: Math.floor(startTurn.startSec),
          endSec: Math.ceil(endTurn.endSec)
        }
      ]
    }
  )

  return {
    actionItems: meeting.actionItems,
    decisions: meeting.decisions,
    openQuestions: meeting.openQuestions,
    sections
  }
}

export {
  MEETING_NOTES_SELECT,
  RECORDING_DURATION_SELECT,
  getMeetingNotes,
  extractMeetingUrlFromGoogleEvent,
  getMeetingPlaybackUrl,
  createMeetingShareSlug,
  getRecordingDurationSec
}
