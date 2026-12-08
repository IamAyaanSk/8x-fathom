import { dateToZonedDayLabel } from '@repo/shared-utils/date'
import { ToolLoopAgent, stepCountIs } from 'ai'

import { AI_MAX_OUTPUT_TOKENS, llmModel } from '../model.js'
import {
  createMeetingAssistantTools,
  type MeetingAssistantToolDeps,
  type MeetingAssistantTools
} from '../tools/meeting-assistant-tools.js'
import { buildMeetingAssistantInstructions } from './meeting-assistant-prompt.js'

function createMeetingAssistantAgent({
  timeZone,
  deps
}: {
  /** The user's IANA time zone. */
  timeZone: string
  deps: MeetingAssistantToolDeps
}): ToolLoopAgent<never, MeetingAssistantTools> {
  return new ToolLoopAgent({
    id: 'ask-8x-fathom',
    model: llmModel,
    maxOutputTokens: AI_MAX_OUTPUT_TOKENS.meetingAssistant,
    instructions: buildMeetingAssistantInstructions({
      today: dateToZonedDayLabel(new Date(), timeZone),
      timeZone
    }),
    tools: createMeetingAssistantTools(deps),
    stopWhen: stepCountIs(6),
    telemetry: { functionId: 'ask-fathom' }
  })
}

export { createMeetingAssistantAgent }
