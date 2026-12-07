import type { MeetingAssistantUITools } from '@repo/shared-validations/meeting-assistant'
import type { UIMessage } from 'ai'

const MEETING_ASSISTANT_API = '/api/v1/meetings/assistant'

type MeetingAssistantUIMessage = UIMessage<
  never,
  never,
  MeetingAssistantUITools
>

export { MEETING_ASSISTANT_API, type MeetingAssistantUIMessage }
