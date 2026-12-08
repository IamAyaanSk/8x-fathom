import { type Chat, useChat } from '@ai-sdk/react'
import { createContext, use } from 'react'

import type { MeetingAssistantUIMessage } from '#lib/meeting-assistant-api'

type MeetingAssistantChatContextValue = {
  chat: Chat<MeetingAssistantUIMessage>
  /** Replaces the conversation with an empty one under a new chat id. */
  startNewChat: () => void
}

const MeetingAssistantChatContext =
  createContext<MeetingAssistantChatContextValue | null>(null)

/** The one Ask Fathom conversation, shared by every page that shows it. */
function useMeetingAssistantChat() {
  const context = use(MeetingAssistantChatContext)
  if (!context) {
    throw new Error(
      'useMeetingAssistantChat must be used inside MeetingAssistantChatProvider'
    )
  }
  return {
    ...useChat({ chat: context.chat }),
    startNewChat: context.startNewChat
  }
}

export { MeetingAssistantChatContext, useMeetingAssistantChat }
