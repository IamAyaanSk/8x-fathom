import { createBaasClient } from '@meeting-baas/sdk'
import type {
  BaasSignedArtifactUrls,
  MeetingBaasParticipant
} from '@repo/shared-validations/meeting'

type MeetingBaasClient = ReturnType<typeof createMeetingBaasClient>

type BotArtifacts = {
  /** Signed URLs, valid for 4 hours from the request. Null once deleted. */
  artifacts: BaasSignedArtifactUrls
  artifactsDeleted: boolean
  participants: MeetingBaasParticipant[]
}

type GetBotArtifactsResult =
  | { success: true; data: BotArtifacts }
  | { success: false; message: string }

function createMeetingBaasClient(apiKey: string) {
  return createBaasClient({
    api_key: apiKey,
    api_version: 'v2'
  })
}

/** Fresh signed artifact URLs and participants of a bot. */
async function getBotArtifacts(
  client: MeetingBaasClient,
  botId: string
): Promise<GetBotArtifactsResult> {
  const details = await client.getBotDetails({ bot_id: botId })
  if (!details.success) {
    return { success: false, message: details.message || details.error }
  }

  const {
    video,
    transcription,
    raw_transcription,
    audio,
    chat_messages,
    artifacts_deleted,
    participants
  } = details.data

  return {
    success: true,
    data: {
      artifacts: {
        video,
        transcription,
        rawTranscription: raw_transcription,
        audio,
        chatMessages: chat_messages
      },
      artifactsDeleted: artifacts_deleted,
      participants: participants.map((participant) => ({
        name: participant.name,
        id: participant.id,
        display_name: participant.display_name,
        profile_picture: participant.profile_picture
      }))
    }
  }
}

export { createMeetingBaasClient, getBotArtifacts }
export type { BotArtifacts, GetBotArtifactsResult, MeetingBaasClient }
