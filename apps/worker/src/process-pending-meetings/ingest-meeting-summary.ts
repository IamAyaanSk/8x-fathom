import { generateMeetingSummary } from '@repo/ai'
import { prisma } from '@repo/db'

import { getErrorMessage } from '#src/error'
import { extendMeetingProcessingLease } from '#src/utils'

const _SUMMARY_TEMPLATE = 'enhanced'

/**
 * Writes the summary from the stored section notes. Returns the error
 * message, or null on success or when already done.
 */
async function ingestMeetingSummary(meetingId: string): Promise<string | null> {
  try {
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: {
        title: true,
        summary: true,
        sections: {
          orderBy: { sectionIndex: 'asc' },
          select: { title: true, gist: true, type: true, summary: true }
        },
        // Until the deprecated whole-transcript step is removed, these
        // include its items too, mostly rewording the section ones.
        actionItems: {
          orderBy: { timestampSec: 'asc' },
          select: { owner: true, text: true }
        },
        decisions: {
          orderBy: { timestampSec: 'asc' },
          select: { text: true }
        },
        openQuestions: {
          orderBy: { timestampSec: 'asc' },
          select: { text: true }
        }
      }
    })

    if (!meeting || meeting.summary !== null) {
      return null
    }

    await extendMeetingProcessingLease(meetingId)
    const { summary } = await generateMeetingSummary({
      meetingTitle: meeting.title,
      template: _SUMMARY_TEMPLATE,
      sections: meeting.sections,
      actionItems: meeting.actionItems,
      decisions: meeting.decisions,
      openQuestions: meeting.openQuestions
    })

    // Never overwrite a summary saved meanwhile (another run, or the user
    // regenerating it).
    await prisma.meeting.updateMany({
      where: { id: meetingId, summary: null },
      data: { summary, summaryTemplate: _SUMMARY_TEMPLATE }
    })
    return null
  } catch (error) {
    console.error(`Summary generation failed for ${meetingId}:`, error)
    return `Summary: ${getErrorMessage(error)}`
  }
}

export { ingestMeetingSummary }
