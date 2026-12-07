import { Chat } from '@ai-sdk/react'
import type { PostMeetingAssistantRequestBody } from '@repo/api-contract/v1/meeting/assistant'
import type { MeetingAssistantUITools } from '@repo/shared-validations/meeting-assistant'
import { DefaultChatTransport, type UIDataTypes, type UIMessage } from 'ai'

const _MEETING_ASSISTANT_API = '/api/v1/meetings/assistant'

type MeetingAssistantUIMessage = UIMessage<
  unknown,
  UIDataTypes,
  MeetingAssistantUITools
>

function createMeetingAssistantChat(): Chat<MeetingAssistantUIMessage> {
  return new Chat<MeetingAssistantUIMessage>({
    transport: new DefaultChatTransport<MeetingAssistantUIMessage>({
      api: _MEETING_ASSISTANT_API,
      // The transport adds the chat `id` and `messages` itself.
      body: (): Omit<PostMeetingAssistantRequestBody, 'id' | 'messages'> => ({
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
      }),
      credentials: 'include',
      headers: {
        'ngrok-skip-browser-warning': 'true'
      }
    })
  })
}

export { createMeetingAssistantChat, type MeetingAssistantUIMessage }
