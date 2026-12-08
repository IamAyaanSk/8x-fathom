import { z } from 'zod/v4'

export const meetingTimestampSecSchema = z.number().int().min(0)

export const meetingScratchpadTextSchema = z.string().trim().min(1).max(4000)

export const meetingHighlightNoteSchema = z.string().trim().max(500)

// ============================================================================
// 1. Status & Lifecycles
// ============================================================================

export const BAAS_STATUS_TO_PROCESS = [
  'joining',
  'in_waiting_room',
  'in_call_recording',
  'transcribing',
  'completed',
  'failed'
] as const

export type BaasStatusToProcess = (typeof BAAS_STATUS_TO_PROCESS)[number]

/** Statuses of a bot that is still running, in forward order. */
export const BAAS_LIVE_STATUSES = [
  'joining',
  'in_waiting_room',
  'in_call_recording',
  'transcribing'
] as const

export type BaasLiveStatus = (typeof BAAS_LIVE_STATUSES)[number]

/**
 * Every MeetingBaas bot status code (detailed and simplified) mapped onto our
 * bot status. Codes not listed here are unknown and must be ignored.
 * `completed` and the failure codes are only trusted from the status poll:
 * webhooks complete or fail a bot through `bot.completed` / `bot.failed`,
 * because a failure-looking `bot.status_change` may be followed by `retrying`.
 */
export const BAAS_STATUS_CODE_MAP = {
  queued: 'joining',
  pickup_delayed: 'joining',
  awaiting_reconciliation: 'joining',
  joining_call: 'joining',
  joining: 'joining',
  retrying: 'joining',
  in_waiting_room: 'in_waiting_room',
  in_waiting_for_host: 'in_waiting_room',
  in_call_not_recording: 'in_waiting_room',
  in_call_recording: 'in_call_recording',
  recording_paused: 'in_call_recording',
  recording_resumed: 'in_call_recording',
  call_ended: 'transcribing',
  recording_succeeded: 'transcribing',
  api_request_stop: 'transcribing',
  transcribing: 'transcribing',
  completed: 'completed',
  failed: 'failed',
  bot_rejected: 'failed',
  bot_removed: 'failed',
  bot_removed_too_early: 'failed',
  waiting_room_timeout: 'failed',
  invalid_meeting_url: 'failed',
  meeting_error: 'failed',
  recording_failed: 'failed',
  transcription_failed: 'failed',
  MEET_LOGIN_UNAVAILABLE: 'failed',
  MEET_LOGIN_REQUIRED: 'failed',
  MEET_LOGIN_FAILED_SAML_REJECTED: 'failed',
  MEET_LOGIN_FAILED_TIMEOUT: 'failed'
} as const satisfies Record<string, BaasStatusToProcess>

export type BaasStatusCode = keyof typeof BAAS_STATUS_CODE_MAP

export const MEETING_PROCESSING_STATUS = [
  'idle',
  'importing',
  'pending',
  'processing',
  'ready',
  'failed'
] as const

export type MeetingProcessingStatus = (typeof MEETING_PROCESSING_STATUS)[number]

export const UI_MEET_STATUS = [
  'joining',
  'ready',
  'failed_processing',
  'failed_to_join',
  'failed_during_call',
  'starting_soon',
  'in_call_recording',
  'call_ended_processing',
  'transcribing',
  'in_waiting_room'
] as const

export type UIMeetStatus = (typeof UI_MEET_STATUS)[number]

/** Why a bot failed, as far as it is safe and useful to tell the user. */
export const MEETING_FAILURE_REASON = [
  'not_admitted',
  'removed',
  'invalid_link',
  'sign_in_required',
  'timed_out'
] as const

export type MeetingFailureReason = (typeof MEETING_FAILURE_REASON)[number]

export const meetingBotUiPhaseSchema = z.enum(UI_MEET_STATUS)
export const meetingFailureReasonSchema = z.enum(MEETING_FAILURE_REASON)

// ============================================================================
// 2. Meeting Domain Entities
// ============================================================================

/** A section's main activity. Mirrors the Prisma `MeetingSectionType` enum. */
export const MEETING_SECTION_TYPES = [
  'discussion',
  'decision',
  'planning',
  'status_update',
  'presentation',
  'q_and_a',
  'small_talk'
] as const

export const meetingSectionTypeSchema = z.enum(MEETING_SECTION_TYPES)

export type MeetingSectionType = z.infer<typeof meetingSectionTypeSchema>

export const meetingActionItemSchema = z.object({
  id: z.string(),
  /** Person responsible, as named in the transcript. Null when unclear. */
  owner: z.string().nullable(),
  text: z.string(),
  timestampSec: meetingTimestampSecSchema.nullable(),
  completed: z.boolean()
})

export type MeetingActionItem = z.infer<typeof meetingActionItemSchema>

/** A decision or open question, timed to the turn that raised it. */
export const meetingTimedNoteSchema = z.object({
  id: z.string(),
  text: z.string(),
  timestampSec: meetingTimestampSecSchema
})

export type MeetingTimedNote = z.infer<typeof meetingTimedNoteSchema>

/** A topical section of the meeting, timed from its first to last turn. */
export const meetingSectionSchema = z.object({
  id: z.string(),
  title: z.string(),
  /** One sentence on what happened or was concluded. */
  gist: z.string(),
  type: meetingSectionTypeSchema,
  summary: z.string(),
  startSec: meetingTimestampSecSchema,
  endSec: meetingTimestampSecSchema
})

export type MeetingSection = z.infer<typeof meetingSectionSchema>

export const meetingHighlightSchema = z.object({
  id: z.string(),
  timestampSec: meetingTimestampSecSchema,
  endTimestampSec: meetingTimestampSecSchema.nullable(),
  note: meetingHighlightNoteSchema.nullable()
})

export type MeetingHighlight = z.infer<typeof meetingHighlightSchema>

export const meetingScratchpadEntrySchema = z.object({
  id: z.string(),
  timestampSec: meetingTimestampSecSchema,
  text: meetingScratchpadTextSchema,
  updatedAt: z.iso.datetime()
})

export type MeetingScratchpadEntry = z.infer<
  typeof meetingScratchpadEntrySchema
>

export const meetingParticipantSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.string().nullable(),
  profilePicture: z.url().nullable()
})

export type MeetingParticipant = z.infer<typeof meetingParticipantSchema>

export const meetingChatMessageSchema = z.object({
  id: z.string(),
  senderName: z.string(),
  text: z.string(),
  sentAt: z.iso.datetime()
})

export type MeetingChatMessage = z.infer<typeof meetingChatMessageSchema>

export const meetingRecordingPlaybackSchema = z.object({
  url: z.url(),
  expiresAt: z.iso.datetime()
})

export type MeetingRecordingPlayback = z.infer<
  typeof meetingRecordingPlaybackSchema
>

// ============================================================================
// 3. Meeting DTOs & Views
// ============================================================================

export const meetingDetailSchema = z.object({
  id: z.string(),
  title: z.string(),
  startTime: z.iso.datetime(),
  endTime: z.iso.datetime(),
  htmlLink: z.url().nullable(),
  uiPhase: meetingBotUiPhaseSchema,
  failureReason: meetingFailureReasonSchema.nullable(),
  summary: z.string().nullable(),
  shareSlug: z.string().nullable(),
  recordingDurationSec: z.number().int().min(0).nullable(),
  recordingStartedAt: z.iso.datetime().nullable(),
  recordingPlayback: meetingRecordingPlaybackSchema.nullable(),
  highlights: z.array(meetingHighlightSchema),
  scratchpadEntries: z.array(meetingScratchpadEntrySchema),
  actionItems: z.array(meetingActionItemSchema),
  decisions: z.array(meetingTimedNoteSchema),
  openQuestions: z.array(meetingTimedNoteSchema),
  sections: z.array(meetingSectionSchema),
  participants: z.array(meetingParticipantSchema),
  chatMessages: z.array(meetingChatMessageSchema)
})

export type MeetingDetail = z.infer<typeof meetingDetailSchema>

export type MeetingPlaybackMedia = Pick<
  MeetingDetail,
  'recordingDurationSec' | 'recordingPlayback' | 'highlights' | 'sections'
>

export const meetingShareDetailSchema = meetingDetailSchema.pick({
  title: true,
  startTime: true,
  endTime: true,
  summary: true,
  recordingDurationSec: true,
  recordingPlayback: true,
  highlights: true,
  actionItems: true,
  decisions: true,
  openQuestions: true,
  sections: true,
  participants: true
})

export type MeetingShareDetail = z.infer<typeof meetingShareDetailSchema>

export const meetingListItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  startTime: z.iso.datetime(),
  endTime: z.iso.datetime(),
  meetingUrl: z.url(),
  htmlLink: z.url().nullable(),
  uiPhase: meetingBotUiPhaseSchema,
  failureReason: meetingFailureReasonSchema.nullable(),
  recordingDurationSec: z.number().int().min(0).nullish()
})

export type MeetingListItem = z.infer<typeof meetingListItemSchema>

export const meetingsListDataSchema = z.object({
  meetings: z.array(meetingListItemSchema)
})

export type MeetingsListData = z.infer<typeof meetingsListDataSchema>

// ============================================================================
// 4. MeetingBaas Transcript & Output
// ============================================================================

export const meetingBaasTranscriptWordSchema = z.object({
  word: z.string(),
  start: z.number(),
  end: z.number(),
  confidence: z.number().optional()
})

export type MeetingBaasTranscriptWord = z.infer<
  typeof meetingBaasTranscriptWordSchema
>

export const meetingBaasTranscriptUtteranceSchema = z.object({
  text: z.string(),
  language: z.string().optional(),
  start: z.number().optional(),
  end: z.number().optional(),
  confidence: z.number().optional(),
  channel: z.number().optional(),
  words: z.array(meetingBaasTranscriptWordSchema).optional(),
  speaker: z.string().optional()
})

export type MeetingBaasTranscriptUtterance = z.infer<
  typeof meetingBaasTranscriptUtteranceSchema
>

export const meetingBaasOutputTranscriptionSchema = z.object({
  bot_id: z.string().optional(),
  provider: z.string().optional(),
  result: z
    .object({
      utterances: z.array(meetingBaasTranscriptUtteranceSchema).default([]),
      languages: z.array(z.string()).optional(),
      total_utterances: z.number().optional(),
      total_duration: z.number().nullish()
    })
    .default({ utterances: [] }),
  created_at: z.string().optional()
})

export type MeetingBaasOutputTranscription = z.infer<
  typeof meetingBaasOutputTranscriptionSchema
>

export const meetingTranscriptLineSchema = z.object({
  startSec: z.number(),
  endSec: z.number(),
  speaker: z.string().nullish(),
  text: z.string()
})

export type MeetingTranscriptLine = z.infer<typeof meetingTranscriptLineSchema>

export const meetingTranscriptLowConfidenceWordSchema =
  meetingBaasTranscriptWordSchema.extend({ confidence: z.number() })

export type MeetingTranscriptLowConfidenceWord = z.infer<
  typeof meetingTranscriptLowConfidenceWordSchema
>

export const meetingTranscriptTurnMetadataSchema = z.object({
  confidence: z.number().nullable(),
  language: z.string().nullable(),
  lowConfidenceWords: z.array(meetingTranscriptLowConfidenceWordSchema)
})

export type MeetingTranscriptTurnMetadata = z.infer<
  typeof meetingTranscriptTurnMetadataSchema
>

export const meetingTranscriptTurnSchema = z.object({
  turnIndex: z.number().int().min(0),
  startSec: z.number(),
  endSec: z.number(),
  speaker: z.string().nullable(),
  text: z.string(),
  metadata: meetingTranscriptTurnMetadataSchema
})

export type MeetingTranscriptTurn = z.infer<typeof meetingTranscriptTurnSchema>

// ============================================================================
// 5. MeetingBaas Artifacts & Chat Files
// ============================================================================

export const baasSignedArtifactUrlsSchema = z.object({
  video: z.url().optional().nullable(),
  transcription: z.url().optional().nullable(),
  rawTranscription: z.url().optional().nullable(),
  audio: z.url().optional().nullable(),
  chatMessages: z.url().optional().nullable()
})

export type BaasSignedArtifactUrls = z.infer<
  typeof baasSignedArtifactUrlsSchema
>

export const meetingBaasChatMessageSchema = z.object({
  message_id: z.string().trim().min(1),
  sender_name: z.string().trim().min(1),
  sender_id: z.number().int().nullish(),
  text: z.string(),
  timestamp: z.iso.datetime()
})

export type MeetingBaasChatMessage = z.infer<
  typeof meetingBaasChatMessageSchema
>

export const meetingBaasChatMessagesFileSchema = z.array(
  meetingBaasChatMessageSchema
)

export type MeetingBaasChatMessagesFile = z.infer<
  typeof meetingBaasChatMessagesFileSchema
>

// ============================================================================
// 6. MeetingBaas Webhooks
// ============================================================================

export const meetingBaasWebhookHeadersSchema = z.object({
  'svix-id': z.string().min(1),
  'svix-timestamp': z.string().min(1),
  'svix-signature': z.string().min(1)
})

export type MeetingBaasWebhookHeaders = z.infer<
  typeof meetingBaasWebhookHeadersSchema
>

export const meetingBaasWebhookExtraSchema = z
  .object({
    meetingId: z.string().optional()
  })
  .loose()
  .nullable()
  .optional()

export type MeetingBaasWebhookExtra = z.infer<
  typeof meetingBaasWebhookExtraSchema
>

export const meetingBaasParticipantSchema = z.object({
  name: z.string(),
  id: z.number().nullable(),
  display_name: z.string().optional(),
  profile_picture: z.string().optional()
})

export type MeetingBaasParticipant = z.infer<
  typeof meetingBaasParticipantSchema
>

export const meetingBaasStatusChangeWebhookSchema = z.object({
  event: z.literal('bot.status_change'),
  data: z.object({
    bot_id: z.string(),
    status: z.object({
      code: z.string(),
      created_at: z.string().optional(),
      start_time: z.number().optional()
    })
  }),
  extra: meetingBaasWebhookExtraSchema
})

export type MeetingBaasStatusChangeWebhook = z.infer<
  typeof meetingBaasStatusChangeWebhookSchema
>

export const meetingBaasCompletedWebhookSchema = z.object({
  event: z.literal('bot.completed'),
  data: z
    .object({
      bot_id: z.string(),
      video: z.url().nullish(),
      transcription: z.url().nullish(),
      raw_transcription: z.url().nullish(),
      audio: z.url().nullish(),
      chat_messages: z.url().nullish(),
      participants: z.array(meetingBaasParticipantSchema).optional(),
      joined_at: z.string().nullable().optional(),
      data_deleted: z.boolean().optional()
    })
    .loose(),
  extra: meetingBaasWebhookExtraSchema
})

export type MeetingBaasCompletedWebhook = z.infer<
  typeof meetingBaasCompletedWebhookSchema
>

export const meetingBaasFailedWebhookSchema = z.object({
  event: z.literal('bot.failed'),
  data: z.object({
    bot_id: z.string(),
    error_code: z.string().optional(),
    error_message: z.string().optional()
  }),
  extra: meetingBaasWebhookExtraSchema
})

export type MeetingBaasFailedWebhook = z.infer<
  typeof meetingBaasFailedWebhookSchema
>

export const meetingBaasWebhookEventSchema = z.discriminatedUnion('event', [
  meetingBaasStatusChangeWebhookSchema,
  meetingBaasCompletedWebhookSchema,
  meetingBaasFailedWebhookSchema
])

export type MeetingBaasWebhookEvent = z.infer<
  typeof meetingBaasWebhookEventSchema
>
