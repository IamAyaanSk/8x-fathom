import { Chat } from '@ai-sdk/react'
import {
  MEETING_ASSISTANT_MAX_REQUEST_BYTES,
  type PostMeetingAssistantRequestBody
} from '@repo/api-contract/v1/meeting/assistant'
import type { MeetingAssistantUITools } from '@repo/shared-validations/meeting-assistant'
import { DefaultChatTransport, type UIDataTypes, type UIMessage } from 'ai'

const _MEETING_ASSISTANT_API = '/api/v1/meetings/assistant'

/**
 * Room kept for the next request beyond the conversation so far: one
 * composer message (300 characters, at most 4 bytes each) and the envelope.
 */
const _NEXT_REQUEST_HEADROOM_BYTES = 8 * 1024

type MeetingAssistantUIMessage = UIMessage<
  unknown,
  UIDataTypes,
  MeetingAssistantUITools
>

type CreateMeetingAssistantChatOptions = {
  /** Called once a request ends, however it ended: answered, stopped or failed. */
  onSettled: () => void
}

function createMeetingAssistantChat({
  onSettled
}: CreateMeetingAssistantChatOptions): Chat<MeetingAssistantUIMessage> {
  return new Chat<MeetingAssistantUIMessage>({
    // onFinish is skipped when the request fails before any reply, so a
    // rejected request (such as the daily limit's 429) also needs onError.
    onFinish: onSettled,
    onError: onSettled,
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

/**
 * True when the conversation is too large to send another message: every
 * request resends it, and the server caps request size (ADR 0025).
 */
function isMeetingAssistantChatFull(
  messages: MeetingAssistantUIMessage[]
): boolean {
  const bytes = new TextEncoder().encode(JSON.stringify(messages)).length
  return (
    bytes > MEETING_ASSISTANT_MAX_REQUEST_BYTES - _NEXT_REQUEST_HEADROOM_BYTES
  )
}

export {
  createMeetingAssistantChat,
  isMeetingAssistantChatFull,
  type MeetingAssistantUIMessage
}
