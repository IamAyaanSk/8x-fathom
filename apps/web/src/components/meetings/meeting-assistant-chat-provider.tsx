import { type ReactNode, useState } from 'react'

import { MeetingAssistantChatContext } from '#hooks/use-meeting-assistant-chat'
import { createMeetingAssistantChat } from '#lib/meeting-assistant-api'

function MeetingAssistantChatProvider({ children }: { children: ReactNode }) {
  const [chat, setChat] = useState(createMeetingAssistantChat)

  // A new chat gets a new id, so the server files it as a new conversation.
  function startNewChat() {
    void chat.stop()
    setChat(createMeetingAssistantChat())
  }

  return (
    <MeetingAssistantChatContext value={{ chat, startNewChat }}>
      {children}
    </MeetingAssistantChatContext>
  )
}

export { MeetingAssistantChatProvider }
