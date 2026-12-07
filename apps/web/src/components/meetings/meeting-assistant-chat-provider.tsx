import { type ReactNode, useState } from 'react'

import { MeetingAssistantChatContext } from '#hooks/use-meeting-assistant-chat'
import { createMeetingAssistantChat } from '#lib/meeting-assistant-api'

function MeetingAssistantChatProvider({ children }: { children: ReactNode }) {
  const [chat] = useState(createMeetingAssistantChat)

  return (
    <MeetingAssistantChatContext value={chat}>
      {children}
    </MeetingAssistantChatContext>
  )
}

export { MeetingAssistantChatProvider }
