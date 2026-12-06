import {
  generateMeetingSectionNotes,
  generateMeetingTranscriptSections
} from '@repo/ai'
import { prisma } from '@repo/db'

import { getErrorMessage } from '#src/error'
import { extendMeetingProcessingLease } from '#src/utils'

/**
 * Splits the meeting's stored turns into sections, writes each section's
 * notes, and stores the sections with their action items, decisions and
 * open questions. Returns the error message, or null on success or when
 * already done.
 */
async function ingestMeetingTranscriptSections(
  meetingId: string
): Promise<string | null> {
  try {
    const meeting = await prisma.meeting.findUnique({
      where: { id: meetingId },
      select: {
        title: true,
        transcriptSectionsExtractedAt: true,
        transcriptTurns: {
          orderBy: { turnIndex: 'asc' },
          select: { turnIndex: true, startSec: true, speaker: true, text: true }
        }
      }
    })

    if (!meeting || meeting.transcriptSectionsExtractedAt !== null) {
      return null
    }

    const turns = meeting.transcriptTurns

    await extendMeetingProcessingLease(meetingId)
    const { sections } = await generateMeetingTranscriptSections({
      turns,
      meetingTitle: meeting.title
    })

    const sectionsWithTurns = sections.map((section) => ({
      ...section,
      turns: turns.filter(
        (turn) =>
          turn.turnIndex >= section.startTurnIndex &&
          turn.turnIndex <= section.endTurnIndex
      )
    }))

    await extendMeetingProcessingLease(meetingId)
    const { sections: notes } = await generateMeetingSectionNotes({
      sections: sectionsWithTurns,
      meetingTitle: meeting.title
    })

    await prisma.$transaction(async (tx) => {
      // Set the marker first: a run that outlived its lease and races a
      // newer one matches no row here and inserts nothing.
      const marked = await tx.meeting.updateMany({
        where: { id: meetingId, transcriptSectionsExtractedAt: null },
        data: { transcriptSectionsExtractedAt: new Date() }
      })

      if (marked.count === 0) {
        return
      }

      await tx.meetingSection.createMany({
        data: notes.map((section, sectionIndex) => ({
          meetingId,
          sectionIndex,
          startTurnIndex: section.startTurnIndex,
          endTurnIndex: section.endTurnIndex,
          title: section.title,
          gist: section.gist,
          type: section.type,
          summary: section.summary
        }))
      })

      await tx.actionItem.createMany({
        data: notes.flatMap((section) =>
          section.actionItems.map((item) => ({
            meetingId,
            owner: item.owner,
            text: item.text,
            timestampSec: item.timestampSec,
            completed: false
          }))
        )
      })

      await tx.meetingDecision.createMany({
        data: notes.flatMap((section) =>
          section.decisions.map((decision) => ({
            meetingId,
            text: decision.text,
            timestampSec: decision.timestampSec
          }))
        )
      })

      await tx.meetingOpenQuestion.createMany({
        data: notes.flatMap((section) =>
          section.openQuestions.map((question) => ({
            meetingId,
            text: question.text,
            timestampSec: question.timestampSec
          }))
        )
      })
    })

    console.log(
      `Transcript sections for ${meetingId}: ${notes.length} section${notes.length === 1 ? '' : 's'}`
    )
    return null
  } catch (error) {
    console.error(`Transcript sections failed for ${meetingId}:`, error)
    return `Transcript sections: ${getErrorMessage(error)}`
  }
}

export { ingestMeetingTranscriptSections }
