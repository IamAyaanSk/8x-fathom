import type {
  MeetingDetail,
  MeetingSection,
  MeetingSectionType
} from '@repo/shared-validations/meeting'

type MeetingNotes = Pick<
  MeetingDetail,
  'actionItems' | 'decisions' | 'openQuestions' | 'sections'
>

const MEETING_SECTION_TYPE_LABELS: Record<MeetingSectionType, string> = {
  discussion: 'Discussion',
  decision: 'Decision',
  planning: 'Planning',
  status_update: 'Status update',
  presentation: 'Presentation',
  q_and_a: 'Q&A',
  small_talk: 'Small talk'
}

/**
 * The section a moment belongs to: the last one starting at or before it.
 * Sections are contiguous and in order, so this also holds where a section's
 * rounded end overlaps the next one's start.
 */
function findSectionAt(
  sections: MeetingSection[],
  timestampSec: number
): MeetingSection | undefined {
  return sections.findLast((section) => section.startSec <= timestampSec)
}

function hasMeetingNotes(notes: MeetingNotes): boolean {
  return (
    notes.actionItems.length > 0 ||
    notes.decisions.length > 0 ||
    notes.openQuestions.length > 0 ||
    notes.sections.length > 0
  )
}

/** Plain-text follow-up email: decisions, action items, open questions. */
function buildFollowUpEmail(title: string, notes: MeetingNotes): string {
  const blocks = [`Follow-up from ${title}`]

  if (notes.decisions.length > 0) {
    blocks.push(
      ['Decisions', ...notes.decisions.map((item) => `- ${item.text}`)].join(
        '\n'
      )
    )
  }

  if (notes.actionItems.length > 0) {
    blocks.push(
      [
        'Action items',
        ...notes.actionItems.map((item) => {
          const box = item.completed ? '[x]' : '[ ]'
          const owner = item.owner ? ` (${item.owner})` : ''
          return `- ${box} ${item.text}${owner}`
        })
      ].join('\n')
    )
  }

  if (notes.openQuestions.length > 0) {
    blocks.push(
      [
        'Open questions',
        ...notes.openQuestions.map((item) => `- ${item.text}`)
      ].join('\n')
    )
  }

  return blocks.join('\n\n')
}

export {
  MEETING_SECTION_TYPE_LABELS,
  buildFollowUpEmail,
  findSectionAt,
  hasMeetingNotes
}
export type { MeetingNotes }
