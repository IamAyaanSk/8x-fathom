import { timeZoneSchema } from '@repo/shared-validations'
import { z } from 'zod/v4'

const postMeetingAssistantRequestBodySchema = z.object({
  messages: z.array(z.unknown()).min(1),
  /** The browser's time zone, for today's date and meeting start times. */
  timeZone: timeZoneSchema
})

type PostMeetingAssistantRequestBody = z.infer<
  typeof postMeetingAssistantRequestBodySchema
>

export { postMeetingAssistantRequestBodySchema }
export type { PostMeetingAssistantRequestBody }
