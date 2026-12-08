import {
  traceMeetingProcessing,
  traceMeetingProcessingStep,
  type MeetingProcessingResult
} from '@repo/ai/telemetry'
import { prisma } from '@repo/db'

import { MAX_PROCESSING_ATTEMPTS } from '#src/constants'
import { ingestMeetingChatMessages } from '#src/process-pending-meetings/ingest-chat-messages'
import { ingestMeetingSummary } from '#src/process-pending-meetings/ingest-meeting-summary'
import { ingestMeetingSectionEmbeddings } from '#src/process-pending-meetings/ingest-section-embeddings'
import { ingestMeetingTranscriptSections } from '#src/process-pending-meetings/ingest-transcript-sections'
import { ingestMeetingTranscriptTurns } from '#src/process-pending-meetings/ingest-transcript-turns'
import { extendMeetingProcessingLease, scheduleMeetingRetry } from '#src/utils'

async function _isStillProcessing(meetingId: string): Promise<boolean> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { processingStatus: true }
  })
  return meeting?.processingStatus === 'processing'
}

async function _runProcessingSteps(
  meetingId: string,
  attempts: number
): Promise<MeetingProcessingResult> {
  await extendMeetingProcessingLease(meetingId)

  // Best-effort: chat messages never block a meeting from being ready.
  await ingestMeetingChatMessages(meetingId)

  const turnsError = await ingestMeetingTranscriptTurns(meetingId)

  // A missing, unparseable or too short transcript fails the meeting before
  // any LLM call.
  if (!(await _isStillProcessing(meetingId))) {
    return { outcome: 'stopped', errors: turnsError ? [turnsError] : [] }
  }

  const errors = turnsError ? [turnsError] : []

  // Sections need the stored turns. Without them, the turns error is
  // already recorded.
  if (!turnsError) {
    const sectionsError = await traceMeetingProcessingStep(
      'ingest-transcript-sections',
      () => ingestMeetingTranscriptSections(meetingId)
    )
    if (sectionsError) {
      errors.push(sectionsError)
    }
  }

  // Section embeddings and the summary need the stored sections.
  const hasSections = errors.length === 0
  if (hasSections) {
    const sectionEmbeddingsError = await traceMeetingProcessingStep(
      'ingest-section-embeddings',
      () => ingestMeetingSectionEmbeddings(meetingId)
    )
    if (sectionEmbeddingsError) {
      errors.push(sectionEmbeddingsError)
    }
  }

  if (hasSections) {
    const summaryError = await traceMeetingProcessingStep(
      'ingest-meeting-summary',
      () => ingestMeetingSummary(meetingId)
    )
    if (summaryError) {
      errors.push(summaryError)
    }
  }

  // Any step error keeps the meeting from ready, even with every marker set.
  if (errors.length === 0) {
    const finished = await prisma.meeting.updateMany({
      where: {
        id: meetingId,
        processingStatus: 'processing',
        summary: { not: null },
        transcriptTurnsIngestedAt: { not: null },
        transcriptSectionsExtractedAt: { not: null },
        sectionEmbeddingsExtractedAt: { not: null }
      },
      data: {
        processingStatus: 'ready',
        processingLeaseExpiresAt: null,
        processingError: null
      }
    })

    if (finished.count > 0) {
      return { outcome: 'ready', errors: [] }
    }
  }

  const retryErrors =
    errors.length > 0 ? errors : ['Processing did not complete']

  // Changes nothing if a step failed the meeting meanwhile.
  await scheduleMeetingRetry({
    meetingId,
    status: 'processing',
    attempts,
    error: retryErrors.join('; ')
  })

  return {
    outcome: attempts >= MAX_PROCESSING_ATTEMPTS ? 'failed' : 'retry',
    errors: retryErrors
  }
}

/**
 * Runs the steps that are still missing, then marks the meeting ready once
 * every marker is set. Otherwise schedules a retry, or fails it at the
 * attempt limit. `attempts` is this run's attempt number. Each run is one
 * trace, in the meeting's session.
 */
export async function processMeeting(
  meetingId: string,
  attempts: number
): Promise<void> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { userId: true }
  })
  if (!meeting) {
    return
  }

  await traceMeetingProcessing(
    { meetingId, userId: meeting.userId, attempt: attempts },
    () => _runProcessingSteps(meetingId, attempts)
  )
}
