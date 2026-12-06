import {
  formatMeetingActionItemText,
  generateMeetingActionItems,
  generateMeetingSummary
} from '@repo/ai'
import { prisma } from '@repo/db'
import { formatMeetingBaasTranscriptForAgent } from '@repo/shared-utils/meeting'

import { getErrorMessage } from '#src/error'
import { ingestMeetingChatMessages } from '#src/process-pending-meetings/ingest-chat-messages'
import { ingestMeetingEmbeddings } from '#src/process-pending-meetings/ingest-embeddings'
import { ingestMeetingSectionEmbeddings } from '#src/process-pending-meetings/ingest-section-embeddings'
import { ingestMeetingTranscriptSections } from '#src/process-pending-meetings/ingest-transcript-sections'
import { ingestMeetingTranscriptTurns } from '#src/process-pending-meetings/ingest-transcript-turns'
import { getR2ObjectUtf8 } from '#src/r2-storage'
import {
  extendMeetingProcessingLease,
  failMeetingProcessing,
  scheduleMeetingRetry
} from '#src/utils'

type TranscriptStepParams = {
  meetingId: string
  meetingTitle: string
  transcript: string
}

/** Returns the error message, or null on success. */
async function _runSummaryStep({
  meetingId,
  meetingTitle,
  transcript
}: TranscriptStepParams): Promise<string | null> {
  try {
    const { summary } = await generateMeetingSummary({
      transcript,
      meetingTitle,
      template: 'enhanced'
    })

    // Never overwrite a summary saved meanwhile (another run, or the user
    // regenerating it).
    await prisma.meeting.updateMany({
      where: { id: meetingId, summary: null },
      data: { summary }
    })
    return null
  } catch (error) {
    console.error(`Summary generation failed for ${meetingId}:`, error)
    return `Summary: ${getErrorMessage(error)}`
  }
}

/**
 * Returns the error message, or null on success.
 *
 * @deprecated Duplicates the action items stored by
 * `ingestMeetingTranscriptSections` (ADR 0016). Remove before merging, with
 * `actionItemsExtractedAt` in the ready condition.
 */
async function _runActionItemsStep({
  meetingId,
  meetingTitle,
  transcript
}: TranscriptStepParams): Promise<string | null> {
  try {
    const { actionItems } = await generateMeetingActionItems({
      transcript,
      meetingTitle
    })

    await prisma.$transaction(async (tx) => {
      // Set the marker first: a run that outlived its lease and races a
      // newer one matches no row here and inserts nothing.
      const marked = await tx.meeting.updateMany({
        where: { id: meetingId, actionItemsExtractedAt: null },
        data: { actionItemsExtractedAt: new Date() }
      })

      if (marked.count === 0 || actionItems.length === 0) {
        return
      }

      await tx.actionItem.createMany({
        data: actionItems.map((item) => ({
          meetingId,
          text: formatMeetingActionItemText(item),
          timestampSec: item.timestampSec,
          completed: false
        }))
      })
    })
    return null
  } catch (error) {
    console.error(`Action items generation failed for ${meetingId}:`, error)
    return `Action items: ${getErrorMessage(error)}`
  }
}

/** Summary and action items. Returns the error messages of failed steps. */
async function _runTranscriptArtifactSteps(
  meetingId: string
): Promise<string[]> {
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId },
    select: {
      id: true,
      title: true,
      transcriptR2Key: true,
      summary: true,
      actionItemsExtractedAt: true
    }
  })

  if (!meeting) {
    return []
  }

  const needsSummary = meeting.summary === null
  const needsActionItems = meeting.actionItemsExtractedAt === null

  if (!needsSummary && !needsActionItems) {
    return []
  }

  if (!meeting.transcriptR2Key) {
    const reason = 'Missing transcript artifact in storage'
    await failMeetingProcessing(meetingId, reason)
    return [reason]
  }

  let rawTranscript: string
  try {
    rawTranscript = await getR2ObjectUtf8(meeting.transcriptR2Key)
  } catch (error) {
    console.error(`Transcript load failed for ${meetingId}:`, error)
    return [`Transcript load: ${getErrorMessage(error)}`]
  }

  let transcript: string
  try {
    transcript = formatMeetingBaasTranscriptForAgent(rawTranscript)
  } catch (error) {
    console.error(`Transcript parse failed for ${meetingId}:`, error)
    const reason = 'Transcript could not be parsed'
    await failMeetingProcessing(meetingId, reason)
    return [reason]
  }

  const errors: string[] = []
  const stepParams = {
    meetingId: meeting.id,
    meetingTitle: meeting.title,
    transcript
  }

  if (needsSummary) {
    await extendMeetingProcessingLease(meetingId)
    const error = await _runSummaryStep(stepParams)
    if (error) errors.push(error)
  }

  if (needsActionItems) {
    await extendMeetingProcessingLease(meetingId)
    const error = await _runActionItemsStep(stepParams)
    if (error) errors.push(error)
  }

  return errors
}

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

  // Section embeddings need the stored sections.
  const hasSections = errors.length === 0
  if (hasSections) {
    const sectionEmbeddingsError =
      await ingestMeetingSectionEmbeddings(meetingId)
    if (sectionEmbeddingsError) {
      errors.push(sectionEmbeddingsError)
    }
  }

  errors.push(...(await _runTranscriptArtifactSteps(meetingId)))

  // A step may have failed the meeting for good.
  if (!(await _isStillProcessing(meetingId))) {
    return
  }

  const embeddingsError = await ingestMeetingEmbeddings(meetingId)
  if (embeddingsError) {
    errors.push(embeddingsError)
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
        sectionEmbeddingsExtractedAt: { not: null },
        transcriptEmbeddingsExtractedAt: { not: null }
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
