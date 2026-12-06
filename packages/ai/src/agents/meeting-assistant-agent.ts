import type { MeetingAssistantUITools } from '@repo/shared-validations/meeting-assistant'
import { ToolLoopAgent, stepCountIs, type UIMessage } from 'ai'

import { llmModel } from '../model.js'
import {
  createMeetingAssistantTools,
  type MeetingAssistantToolDeps,
  type MeetingAssistantTools
} from '../tools/meeting-assistant-tools.js'
import {
  buildMeetingAssistantInstructions,
  type MeetingAssistantContext
} from './meeting-assistant-prompt.js'

type MeetingAssistantUIMessage = UIMessage<
  never,
  never,
  MeetingAssistantUITools
>

function createMeetingAssistantAgent({
  context,
  deps
}: {
  context: MeetingAssistantContext
  deps: MeetingAssistantToolDeps
}): ToolLoopAgent<never, MeetingAssistantTools> {
  return new ToolLoopAgent({
    id: 'ask-8x-fathom',
    model: llmModel,
    instructions: buildMeetingAssistantInstructions({
      context,
      today: new Date().toISOString().slice(0, 10)
    }),
    tools: createMeetingAssistantTools(deps),
    stopWhen: stepCountIs(6)
  })
}

export { createMeetingAssistantAgent }
export type { MeetingAssistantContext, MeetingAssistantUIMessage }
