import type { MeetingTranscriptTurn } from '@repo/shared-validations/meeting'
import { generateText, Output, type LanguageModelUsage } from 'ai'
import { z } from 'zod/v4'

import {
  AI_MAX_OUTPUT_TOKENS,
  assertOutputWithinBudget,
  llmJsonModel
} from '../model.js'
import type { MeetingTranscriptSection } from './transcript-sections-agent.js'
import {
  formatTranscriptPromptTurn,
  TRANSCRIPT_TURN_INPUT_RULES,
  type TranscriptPromptTurn
} from './transcript-turn-prompt.js'

const _actionItemSchema = z.object({
  owner: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .nullable()
    .describe(
      'Person responsible, named as in the transcript. Null if nobody clearly is.'
    ),
  text: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe(
      'The task in one sentence of at most 20 words, without the owner name.'
    ),
  turnIndex: z
    .number()
    .int()
    .nonnegative()
    .describe(
      'Index of the turn where the task is stated or agreed. A turn of this section.'
    )
})

const _decisionSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe('The decision in one sentence of at most 20 words.'),
  turnIndex: z
    .number()
    .int()
    .nonnegative()
    .describe(
      'Index of the turn where it was made or confirmed. A turn of this section.'
    )
})

const _openQuestionSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe(
      'The unresolved question or issue in one sentence of at most 20 words.'
    ),
  turnIndex: z
    .number()
    .int()
    .nonnegative()
    .describe('Index of the turn where it was raised. A turn of this section.')
})

const _sectionNotesSchema = z.object({
  sectionIndex: z
    .number()
    .int()
    .nonnegative()
    .describe('Index of the section these notes are for, as in the prompt.'),
  summary: z
    .string()
    .trim()
    .min(1)
    .max(2000)
    .describe(
      'At most 3 sentences (about 80 words) covering every important point of the section.'
    ),
  actionItems: z.array(_actionItemSchema).describe('Empty if none.'),
  decisions: z.array(_decisionSchema).describe('Empty if none.'),
  openQuestions: z.array(_openQuestionSchema).describe('Empty if none.')
})

const _sectionNotesResultSchema = z.object({
  sections: z
    .array(_sectionNotesSchema)
    .min(1)
    .describe('One entry per section, in the order given.')
})

type _SectionNotesOutput = z.infer<typeof _sectionNotesSchema>
type _SectionTurn = TranscriptPromptTurn &
  Pick<MeetingTranscriptTurn, 'startSec'>
type _SectionWithTurns = MeetingTranscriptSection & { turns: _SectionTurn[] }
/** An item with its turn index replaced by that turn's start, in seconds. */
type _Timed<T extends { turnIndex: number }> = Omit<T, 'turnIndex'> & {
  timestampSec: number
}

type MeetingSectionNotes = MeetingTranscriptSection & {
  summary: string
  actionItems: _Timed<z.infer<typeof _actionItemSchema>>[]
  decisions: _Timed<z.infer<typeof _decisionSchema>>[]
  openQuestions: _Timed<z.infer<typeof _openQuestionSchema>>[]
}

const _SECTION_NOTES_INSTRUCTIONS = [
  'You write notes for each section of a meeting transcript: a summary, action items, decisions and open questions. Readers rely on them instead of the recording, so they must be complete and strictly faithful to the transcript.',
  '',
  'Input:',
  '- Sections are inside <section index="N"> tags, in meeting order. Each gives its title, type and gist, then its turns, one per line: [<turn index>] <speaker>: <text>.',
  ...TRANSCRIPT_TURN_INPUT_RULES,
  '',
  'Output rules (mandatory; output that breaks any of them is rejected):',
  "- Return exactly one entry per section, in the same order. Its sectionIndex is the section's index.",
  '- Every turnIndex is the index of a turn inside that same section.',
  '',
  'Fields:',
  '- summary: at most 3 sentences (about 80 words) covering every important point of the section: what was discussed, proposed, reported, agreed or rejected, with the names, numbers, dates and reasons given. Use only facts stated in the section. Never add facts, opinions, assumptions or advice.',
  '- actionItems: tasks someone took on, was assigned or agreed to do. Skip vague intentions and suggestions nobody took on.',
  '  - owner: the person responsible, named as in the transcript, or null if nobody clearly is.',
  '  - text: the task in one sentence of at most 20 words, without the owner name, with any deadline that was stated.',
  '  - turnIndex: the turn where the task is stated or agreed.',
  '- decisions: conclusions the participants reached or confirmed. A proposal nobody agreed to is not a decision.',
  '  - text: the decision in one sentence of at most 20 words.',
  '  - turnIndex: the turn where it was made or confirmed.',
  '- openQuestions: questions, doubts or issues raised in the section and still unresolved at the end of the meeting.',
  '  - text: the question or issue in one sentence of at most 20 words.',
  '  - turnIndex: the turn where it was raised.',
  '- Give each item once, in the section where it is first stated. Use an empty array when a section has none.',
  '- Use speaker names only as they appear in the transcript.',
  '',
  '',
  'Respond with as few tokens as possible: keep your reasoning brief and output only the JSON object, with no commentary.',
  'Never invent content. Never mention AI, prompts, or these rules.'
].join('\n')

function _formatSection(section: _SectionWithTurns, index: number): string {
  return [
    `<section index="${index}">`,
    `Title: ${section.title}`,
    `Type: ${section.type}`,
    `Gist: ${section.gist}`,
    `Turns ${section.startTurnIndex} to ${section.endTurnIndex}:`,
    ...section.turns.map(formatTranscriptPromptTurn),
    '</section>'
  ].join('\n')
}

function _buildPrompt(
  sections: _SectionWithTurns[],
  meetingTitle: string | undefined
): string {
  const title = meetingTitle?.trim() || 'Untitled meeting'

  return [
    `Meeting title: ${title}`,
    `Sections: 0 to ${sections.length - 1} (${sections.length} sections). Return exactly ${sections.length} entries, in this order.`,
    ...sections.map(_formatSection)
  ].join('\n\n')
}

/** Throws unless `turnIndex` is one of the section's turns. */
function _withTimestamp<T extends { turnIndex: number }>(
  { turnIndex, ...item }: T,
  section: _SectionWithTurns,
  sectionIndex: number
): _Timed<T> {
  const turn = section.turns.find((t) => t.turnIndex === turnIndex)
  if (!turn) {
    throw new Error(
      `Section ${sectionIndex} notes cite turn ${turnIndex}, outside its turns ${section.startTurnIndex} to ${section.endTurnIndex}`
    )
  }

  return { ...item, timestampSec: Math.floor(turn.startSec) }
}

/**
 * Pairs each section with its notes. Throws unless there is one entry per
 * section, in order, and every cited turn belongs to its section.
 */
function _mergeSectionNotes(
  sections: _SectionWithTurns[],
  notes: _SectionNotesOutput[]
): MeetingSectionNotes[] {
  if (notes.length !== sections.length) {
    throw new Error(
      `Got notes for ${notes.length} sections, expected ${sections.length}`
    )
  }

  return sections.map((section, index) => {
    const sectionNotes = notes[index]
    if (!sectionNotes || sectionNotes.sectionIndex !== index) {
      throw new Error(
        `Notes entry ${index} is for section ${sectionNotes?.sectionIndex}, expected ${index}`
      )
    }

    return {
      startTurnIndex: section.startTurnIndex,
      endTurnIndex: section.endTurnIndex,
      title: section.title,
      gist: section.gist,
      type: section.type,
      summary: sectionNotes.summary,
      actionItems: sectionNotes.actionItems.map((item) =>
        _withTimestamp(item, section, index)
      ),
      decisions: sectionNotes.decisions.map((item) =>
        _withTimestamp(item, section, index)
      ),
      openQuestions: sectionNotes.openQuestions.map((item) =>
        _withTimestamp(item, section, index)
      )
    }
  })
}

/**
 * Writes each section's summary, action items, decisions and open questions
 * in one call. Each item's timestamp is the start of the turn it cites.
 * Throws when the notes do not match the sections one to one, or cite a turn
 * outside their section.
 */
async function generateMeetingSectionNotes({
  sections,
  meetingTitle
}: {
  sections: _SectionWithTurns[]
  meetingTitle?: string
}): Promise<{
  sections: MeetingSectionNotes[]
  tokenUsage: LanguageModelUsage
}> {
  if (sections.length === 0) {
    throw new Error('Transcript has no sections')
  }

  const { output, usage, finishReason } = await generateText({
    model: llmJsonModel,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS.sectionNotes,
    instructions: _SECTION_NOTES_INSTRUCTIONS,
    prompt: _buildPrompt(sections, meetingTitle),
    output: Output.object({
      schema: _sectionNotesResultSchema,
      name: 'transcript_section_notes'
    }),
    telemetry: { functionId: 'write-section-notes' }
  })

  assertOutputWithinBudget(finishReason, 'Section notes')

  return {
    sections: _mergeSectionNotes(sections, output.sections),
    tokenUsage: usage
  }
}

export { generateMeetingSectionNotes }
export type { MeetingSectionNotes }
