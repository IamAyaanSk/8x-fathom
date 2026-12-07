import { type Chat, useChat } from '@ai-sdk/react'
import { createContext, use } from 'react'

import type { MeetingAssistantUIMessage } from '#lib/meeting-assistant-api'

const MeetingAssistantChatContext =
  createContext<Chat<MeetingAssistantUIMessage> | null>(null)

/** The one Ask Fathom conversation, shared by every page that shows it. */
function useMeetingAssistantChat() {
  const chat = use(MeetingAssistantChatContext)
  if (!chat) {
    throw new Error(
      'useMeetingAssistantChat must be used inside MeetingAssistantChatProvider'
    )
  }
  return useChat({ chat })
}

export { MeetingAssistantChatContext, useMeetingAssistantChat }
