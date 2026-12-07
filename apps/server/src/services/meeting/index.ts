import { randomBytes } from 'node:crypto'

import type { Prisma } from '@repo/db'
import { calendarDurationSec } from '@repo/shared-utils/date'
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

export {
  RECORDING_DURATION_SELECT,
  extractMeetingUrlFromGoogleEvent,
  getMeetingPlaybackUrl,
  createMeetingShareSlug,
  getRecordingDurationSec
}
