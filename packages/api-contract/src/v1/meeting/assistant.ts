import { timeZoneSchema } from '@repo/shared-validations'
import { z } from 'zod/v4'

/**
 * Largest assistant request body the server accepts. The chat resends the
 * whole conversation each turn, so a chat near it must start over (ADR 0025).
 */
const MEETING_ASSISTANT_MAX_REQUEST_BYTES = 250 * 1024

const postMeetingAssistantRequestBodySchema = z.object({
  /** The chat's id, sent by the AI SDK chat transport. One per conversation. */
  id: z.string().trim().min(1).max(128),
  messages: z.array(z.unknown()).min(1),
  /** The browser's time zone, for today's date and meeting start times. */
  timeZone: timeZoneSchema
})

type PostMeetingAssistantRequestBody = z.infer<
  typeof postMeetingAssistantRequestBodySchema
>

export {
  MEETING_ASSISTANT_MAX_REQUEST_BYTES,
  postMeetingAssistantRequestBodySchema
}
export type { PostMeetingAssistantRequestBody }
