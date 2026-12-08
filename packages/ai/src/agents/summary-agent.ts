import type { SummaryTemplateId } from '@repo/shared-validations/summary'
import { generateText, type LanguageModelUsage } from 'ai'
import { z } from 'zod/v4'

import {
  AI_MAX_OUTPUT_TOKENS,
  assertOutputWithinBudget,
  llmModel
} from '../model.js'
import type { MeetingSectionNotes } from './section-notes-agent.js'
import { buildMeetingSummarySystemPrompt } from './summary-templates.js'

const meetingSummarySchema = z.object({
  summary: z
    .string()
    .min(1)
    .describe('Section-based meeting summary in markdown.')
})

type MeetingSummaryInput = {
  meetingTitle?: string
  template: SummaryTemplateId
  additionalDirections?: string
  sections: Pick<MeetingSectionNotes, 'title' | 'gist' | 'type' | 'summary'>[]
  actionItems: Pick<
    MeetingSectionNotes['actionItems'][number],
    'owner' | 'text'
  >[]
  decisions: Pick<MeetingSectionNotes['decisions'][number], 'text'>[]
  openQuestions: Pick<MeetingSectionNotes['openQuestions'][number], 'text'>[]
}

function _formatList(tag: string, lines: string[]): string {
  const body = lines.length > 0 ? lines : ['(none)']
  return [`<${tag}>`, ...body, `</${tag}>`].join('\n')
}

function _buildPrompt(input: MeetingSummaryInput): string {
  const title = input.meetingTitle?.trim() || 'Untitled meeting'
  const sections = input.sections.map((section, index) =>
    [
      `<section index="${index}">`,
      `Title: ${section.title}`,
      `Type: ${section.type}`,
      `Gist: ${section.gist}`,
      `Summary: ${section.summary}`,
      '</section>'
    ].join('\n')
  )

  return [
    `Meeting title: ${title}`,
    ['<sections>', ...sections, '</sections>'].join('\n'),
    _formatList(
      'action_items',
      // No owner prefix when the transcript names no owner.
      input.actionItems.map((item) =>
        item.owner ? `- ${item.owner}: ${item.text}` : `- ${item.text}`
      )
    ),
    _formatList(
      'decisions',
      input.decisions.map((decision) => `- ${decision.text}`)
    ),
    _formatList(
      'open_questions',
      input.openQuestions.map((question) => `- ${question.text}`)
    )
  ].join('\n\n')
}

/**
 * Writes the markdown summary shown to the user from the meeting's section
 * notes. Throws when there are no sections.
 */
async function generateMeetingSummary(input: MeetingSummaryInput): Promise<{
  summary: string
  tokenUsage: LanguageModelUsage
}> {
  if (input.sections.length === 0) {
    throw new Error('Meeting has no sections')
  }

  const { text, usage, finishReason } = await generateText({
    model: llmModel,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS.meetingSummary,
    system: buildMeetingSummarySystemPrompt({
      template: input.template,
      additionalDirections: input.additionalDirections
    }),
    prompt: _buildPrompt(input),
    telemetry: { functionId: 'write-meeting-summary' }
  })

  // A cut-off summary would otherwise be saved as if complete.
  assertOutputWithinBudget(finishReason, 'Meeting summary')

  const summary = meetingSummarySchema.parse({ summary: text.trim() }).summary

  return { summary, tokenUsage: usage }
}

export { generateMeetingSummary }
