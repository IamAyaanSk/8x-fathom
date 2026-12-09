import { meetingsQueryKeys } from '@repo/api-client/v1/meetings/hooks'
import { useQueryClient } from '@tanstack/react-query'
import { type ReactNode, useState } from 'react'

import { MeetingAssistantChatContext } from '#hooks/use-meeting-assistant-chat'
import { createMeetingAssistantChat } from '#lib/meeting-assistant-api'

function MeetingAssistantChatProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()

  // Every request counts against the daily AI limit (ADR 0030), so the usage
  // is refetched once each one ends.
  function createChat() {
    return createMeetingAssistantChat({
      onSettled: () => {
        void queryClient.invalidateQueries({
          queryKey: meetingsQueryKeys.aiUsage()
        })
      }
    })
  }

  const [chat, setChat] = useState(createChat)

  // A new chat gets a new id, so the server files it as a new conversation.
  function startNewChat() {
    void chat.stop()
    setChat(createChat())
  }

  return (
    <MeetingAssistantChatContext value={{ chat, startNewChat }}>
      {children}
    </MeetingAssistantChatContext>
  )
}

export { MeetingAssistantChatProvider }
