import {
  formatMeetingActionItemText,
  generateMeetingActionItems
} from '@repo/ai'
import { prisma } from '@repo/db'
import { formatMeetingBaasTranscriptForAgent } from '@repo/shared-utils/meeting'

import { getErrorMessage } from '#src/error'
import { ingestMeetingChatMessages } from '#src/process-pending-meetings/ingest-chat-messages'
import { ingestMeetingSummary } from '#src/process-pending-meetings/ingest-meeting-summary'
import { ingestMeetingSectionEmbeddings } from '#src/process-pending-meetings/ingest-section-embeddings'
import { ingestMeetingTranscriptSections } from '#src/process-pending-meetings/ingest-transcript-sections'
import { ingestMeetingTranscriptTurns } from '#src/process-pending-meetings/ingest-transcript-turns'
import { getR2ObjectUtf8 } from '#src/r2-storage'
import {
  extendMeetingProcessingLease,
  failMeetingProcessing,
  scheduleMeetingRetry
} from '#src/utils'

async function _isStillProcessing(meetingId: string): Promise<boolean> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: { processingStatus: true }
  })
  return meeting?.processingStatus === 'processing'
}

/**
 * Runs the steps that are still missing, then marks the meeting ready once
 * every marker is set. Otherwise schedules a retry, or fails it at the
 * attempt limit. `attempts` is this run's attempt number.
 */
export async function processMeeting(
  meetingId: string,
  attempts: number
): Promise<void> {
  await extendMeetingProcessingLease(meetingId)

  // Best-effort: chat messages never block a meeting from being ready.
  await ingestMeetingChatMessages(meetingId)

  const turnsError = await ingestMeetingTranscriptTurns(meetingId)

  // A missing, unparseable or too short transcript fails the meeting before
  // any LLM call.
  if (!(await _isStillProcessing(meetingId))) {
    return
  }

  const errors = turnsError ? [turnsError] : []

  // Sections need the stored turns. Without them, the turns error is
  // already recorded.
  if (!turnsError) {
    const sectionsError = await ingestMeetingTranscriptSections(meetingId)
    if (sectionsError) {
      errors.push(sectionsError)
    }
  }

  // Section embeddings and the summary need the stored sections.
  const hasSections = errors.length === 0
  if (hasSections) {
    const sectionEmbeddingsError =
      await ingestMeetingSectionEmbeddings(meetingId)
    if (sectionEmbeddingsError) {
      errors.push(sectionEmbeddingsError)
    }
  }

  // After the action items step, so the summary gets its items too.
  if (hasSections) {
    const summaryError = await ingestMeetingSummary(meetingId)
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
        actionItemsExtractedAt: { not: null },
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
      return
    }
  }

  // Changes nothing if a step failed the meeting meanwhile.
  await scheduleMeetingRetry({
    meetingId,
    status: 'processing',
    attempts,
    error: errors.join('; ') || 'Processing did not complete'
  })
}
