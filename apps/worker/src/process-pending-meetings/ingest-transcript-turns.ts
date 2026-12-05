import { prisma } from '@repo/db'
import { getMeetingTranscriptTurns } from '@repo/shared-utils/transcript'
import type { MeetingTranscriptTurn } from '@repo/shared-validations/meeting'

import { getErrorMessage } from '#src/error'
import { MIN_TRANSCRIPT_WORD_COUNT } from '#src/process-pending-meetings/constants'
import { getR2ObjectUtf8 } from '#src/r2-storage'
import { failMeetingProcessing } from '#src/utils'

function _countWords(turns: MeetingTranscriptTurn[]): number {
  return turns.reduce((count, turn) => count + turn.text.split(/\s+/).length, 0)
}

/**
 * Stores the transcript's turns. Fails the meeting for good when the
 * transcript is missing, unparseable or too short. Returns the error
 * message, or null on success or when already done.
 */
async function ingestMeetingTranscriptTurns(
  meetingId: string
): Promise<string | null> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { transcriptR2Key: true, transcriptTurnsIngestedAt: true }
  })

  if (!meeting || meeting.transcriptTurnsIngestedAt !== null) {
    return null
  }

  if (!meeting.transcriptR2Key) {
    const reason = 'Missing transcript artifact in storage'
    await failMeetingProcessing(meetingId, reason)
    return reason
  }

  let rawTranscript: string
  try {
    rawTranscript = await getR2ObjectUtf8(meeting.transcriptR2Key)
  } catch (error) {
    console.error(`Transcript load failed for ${meetingId}:`, error)
    return `Transcript turns: ${getErrorMessage(error)}`
  }

  let turns: MeetingTranscriptTurn[]
  try {
    turns = getMeetingTranscriptTurns(rawTranscript)
  } catch (error) {
    console.error(`Transcript parse failed for ${meetingId}:`, error)
    const reason = 'Transcript could not be parsed'
    await failMeetingProcessing(meetingId, reason)
    return reason
  }

  if (_countWords(turns) < MIN_TRANSCRIPT_WORD_COUNT) {
    const reason = 'Meeting was too short'
    await failMeetingProcessing(meetingId, reason)
    return reason
  }

  try {
    await prisma.$transaction(async (tx) => {
      // Set the marker first: a run that outlived its lease and races a
      // newer one matches no row here and inserts nothing.
      const marked = await tx.meeting.updateMany({
        where: { id: meetingId, transcriptTurnsIngestedAt: null },
        data: { transcriptTurnsIngestedAt: new Date() }
      })

      if (marked.count === 0) {
        return
      }

      await tx.transcriptTurn.createMany({
        data: turns.map((turn) => ({ meetingId, ...turn }))
      })
    })
    return null
  } catch (error) {
    console.error(`Transcript turns ingest failed for ${meetingId}:`, error)
    return `Transcript turns: ${getErrorMessage(error)}`
  }
}

export { ingestMeetingTranscriptTurns }
