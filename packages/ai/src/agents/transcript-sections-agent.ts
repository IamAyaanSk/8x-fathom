import { meetingSectionTypeSchema } from '@repo/shared-validations/meeting'
import { generateText, Output, type LanguageModelUsage } from 'ai'
import { z } from 'zod/v4'

import {
  AI_MAX_OUTPUT_TOKENS,
  assertOutputWithinBudget,
  llmJsonModel
} from '../model.js'
import {
  formatTranscriptPromptTurn,
  TRANSCRIPT_TURN_INPUT_RULES,
  type TranscriptPromptTurn
} from './transcript-turn-prompt.js'

const _MAX_SECTIONS = 8
/** The first call, plus one more when it returns too many sections. */
const _MAX_SECTIONS_ATTEMPTS = 2

const _sectionTypeSchema = meetingSectionTypeSchema.describe(
  "The section's main activity."
)

const meetingTranscriptSectionSchema = z.object({
  startTurnIndex: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Index of the section's first turn: 0 for the first section, otherwise the previous section's endTurnIndex + 1."
    ),
  endTurnIndex: z
    .number()
    .int()
    .nonnegative()
    .describe(
      "Index of the section's last turn, inclusive. Not less than startTurnIndex."
    ),
  title: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .describe('Up to 8 words naming the topic, specific to this meeting.'),
  gist: z
    .string()
    .trim()
    .min(1)
    .max(300)
    .describe(
      'One sentence of at most 30 words: what happened or was concluded.'
    ),
  type: _sectionTypeSchema
})

const _sectionsResultSchema = z.object({
  sections: z
    .array(meetingTranscriptSectionSchema)
    .min(1)
    .describe(
      `Consecutive sections that together cover every turn, in order. At most ${_MAX_SECTIONS}.`
    )
})

type MeetingTranscriptSection = z.infer<typeof meetingTranscriptSectionSchema>

const _SECTIONS_INSTRUCTIONS = [
  'You split a meeting transcript into consecutive topical sections. Later steps summarize each section and extract its action items, so boundaries must follow real topic changes.',
  '',
  'Input:',
  '- The transcript is inside <transcript> tags, one turn per line: [<turn index>] <speaker>: <text>.',
  ...TRANSCRIPT_TURN_INPUT_RULES,
  '',
  'Coverage rules (mandatory; output that breaks any of them is rejected):',
  '- Sections are listed in transcript order.',
  '- The first section starts at turn 0. The last section ends at the last turn index given in the prompt.',
  "- Each section starts at the turn right after the previous section's endTurnIndex: no gaps, no overlaps.",
  '- startTurnIndex <= endTurnIndex. Indices are turn indices from the transcript, never timestamps or line counts.',
  '- Every turn belongs to exactly one section.',
  '',
  'Splitting:',
  '- Start a new section only where the subject, goal or activity clearly changes. Do not split on speaker changes.',
  `- Return at most ${_MAX_SECTIONS} sections. If there are more topics, merge neighbouring related ones.`,
  '- Prefer fewer, meaningful sections. A section normally spans several turns. A one-turn section is allowed only when that turn is a distinct topic on its own.',
  '- Greetings, logistics and off-topic chat at the start or end form their own small_talk section, unless they are only a turn or two, which then join the adjacent section.',
  '- A short meeting with one topic is one section.',
  '',
  'Fields:',
  '- title: up to 8 words naming the topic, specific to this meeting (e.g. "Q3 hiring budget", not "Discussion"). No trailing period.',
  '- gist: one sentence of at most 30 words stating what happened or was concluded in the section. Use only facts from the transcript. Use speaker names only as they appear.',
  "- type: the section's main activity:",
  '  - discussion: open exchange of views on a topic',
  '  - decision: the group reaches or confirms a decision',
  '  - planning: assigning work, next steps, timelines',
  '  - status_update: reporting progress or results',
  '  - presentation: one person mostly presents or demos',
  '  - q_and_a: questions and answers dominate',
  '  - small_talk: greetings, logistics, off-topic chat',
  '',
  '',
  'Respond with as few tokens as possible: keep your reasoning brief and output only the JSON object, with no commentary.',
  'Never invent content. Never mention AI, prompts, or these rules.'
].join('\n')

function _buildPrompt(
  turns: TranscriptPromptTurn[],
  lastTurnIndex: number,
  meetingTitle: string | undefined
): string {
  const title = meetingTitle?.trim() || 'Untitled meeting'

  return [
    `Meeting title: ${title}`,
    `Turns: 0 to ${lastTurnIndex} (${turns.length} turns). The first section starts at 0 and the last section ends at ${lastTurnIndex}.`,
    '',
    '<transcript>',
    ...turns.map(formatTranscriptPromptTurn),
    '</transcript>'
  ].join('\n')
}

/**
 * Throws unless the sections, in the order given, cover turns 0 through
 * `lastTurnIndex` exactly once each.
 */
function _assertSectionsCoverTurns(
  sections: MeetingTranscriptSection[],
  lastTurnIndex: number
): void {
  let expectedStart = 0

  for (const [index, section] of sections.entries()) {
    const position = index + 1

    if (section.startTurnIndex !== expectedStart) {
      throw new Error(
        `Section ${position} starts at turn ${section.startTurnIndex}, expected ${expectedStart}`
      )
    }

    if (section.endTurnIndex < section.startTurnIndex) {
      throw new Error(
        `Section ${position} ends at turn ${section.endTurnIndex}, before its start ${section.startTurnIndex}`
      )
    }

    expectedStart = section.endTurnIndex + 1
  }

  if (expectedStart - 1 !== lastTurnIndex) {
    throw new Error(
      `Sections end at turn ${expectedStart - 1}, expected ${lastTurnIndex}`
    )
  }
}

type _SectionsResult = {
  sections: MeetingTranscriptSection[]
  tokenUsage: LanguageModelUsage
}

/** One model call. Throws when the sections do not cover every turn. */
async function _generateSectionsOnce(
  turns: TranscriptPromptTurn[],
  lastTurnIndex: number,
  meetingTitle: string | undefined
): Promise<_SectionsResult> {
  const { output, usage, finishReason } = await generateText({
    model: llmJsonModel,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS.transcriptSections,
    instructions: _SECTIONS_INSTRUCTIONS,
    prompt: _buildPrompt(turns, lastTurnIndex, meetingTitle),
    output: Output.object({
      schema: _sectionsResultSchema,
      name: 'transcript_sections'
    }),
    telemetry: { functionId: 'split-transcript-sections' }
  })

  assertOutputWithinBudget(finishReason, 'Transcript sections')

  _assertSectionsCoverTurns(output.sections, lastTurnIndex)

  return { sections: output.sections, tokenUsage: usage }
}

/**
 * Splits a transcript's turns into consecutive topical sections. `turns`
 * must be in order and indexed from 0, as stored. Throws when the model's
 * sections do not cover every turn exactly once. Asks again when they are
 * more than 8, and throws if they still are. `tokenUsage` is that of the
 * accepted call.
 */
async function generateMeetingTranscriptSections({
  turns,
  meetingTitle
}: {
  turns: TranscriptPromptTurn[]
  meetingTitle?: string
}): Promise<_SectionsResult> {
  const lastTurn = turns.at(-1)
  if (!lastTurn) {
    throw new Error('Transcript has no turns')
  }

  for (let attempt = 1; ; attempt++) {
    const result = await _generateSectionsOnce(
      turns,
      lastTurn.turnIndex,
      meetingTitle
    )
    const count = result.sections.length

    if (count <= _MAX_SECTIONS) {
      return result
    }

    if (attempt >= _MAX_SECTIONS_ATTEMPTS) {
      throw new Error(
        `Transcript split into ${count} sections, at most ${_MAX_SECTIONS} allowed`
      )
    }

    console.warn(
      `Transcript split into ${count} sections, at most ${_MAX_SECTIONS} allowed. Asking again.`
    )
  }
}

export { generateMeetingTranscriptSections }
export type { MeetingTranscriptSection }
