import {
  generateMeetingTranscriptSections,
  type MeetingTranscriptSection
} from '@repo/ai'
import { prisma } from '@repo/db'

import { getErrorMessage } from '#src/error'
import { extendMeetingProcessingLease } from '#src/utils'

type TranscriptSectionsResult =
  | { ok: true; sections: MeetingTranscriptSection[] }
  | { ok: false; error: string }

/** Splits the meeting's stored turns into sections. Persists nothing. */
async function runTranscriptSectionsStep(
  meetingId: string
): Promise<TranscriptSectionsResult> {
  try {
    const meeting = await prisma.meeting.findUniqueOrThrow({
      where: { id: meetingId },
      select: {
        title: true,
        transcriptTurns: {
          orderBy: { turnIndex: 'asc' },
          select: { turnIndex: true, speaker: true, text: true }
        }
      }
    })

    await extendMeetingProcessingLease(meetingId)
    const { sections } = await generateMeetingTranscriptSections({
      turns: meeting.transcriptTurns,
      meetingTitle: meeting.title
    })

    console.log(
      `Transcript sections for ${meetingId}: ${sections.length} section${sections.length === 1 ? '' : 's'}`
    )
    return { ok: true, sections }
  } catch (error) {
    console.error(`Transcript sections failed for ${meetingId}:`, error)
    return {
      ok: false,
      error: `Transcript sections: ${getErrorMessage(error)}`
    }
  }
}

export { runTranscriptSectionsStep }
