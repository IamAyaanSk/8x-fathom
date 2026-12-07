import { dateToZonedDayLabel } from '@repo/shared-utils/date'
import type { MeetingAssistantUITools } from '@repo/shared-validations/meeting-assistant'
import { ToolLoopAgent, stepCountIs, type UIMessage } from 'ai'

import { llmModel } from '../model.js'
import {
  createMeetingAssistantTools,
  type MeetingAssistantToolDeps,
  type MeetingAssistantTools
} from '../tools/meeting-assistant-tools.js'
import { buildMeetingAssistantInstructions } from './meeting-assistant-prompt.js'

type MeetingAssistantUIMessage = UIMessage<
  never,
  never,
  MeetingAssistantUITools
>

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
    instructions: buildMeetingAssistantInstructions({
      today: dateToZonedDayLabel(new Date(), timeZone),
      timeZone
    }),
    tools: createMeetingAssistantTools(deps),
    stopWhen: stepCountIs(6)
  })
}

export { createMeetingAssistantAgent }
export type { MeetingAssistantUIMessage }
