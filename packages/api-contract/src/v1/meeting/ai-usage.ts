import { z } from 'zod/v4'

import { _createResponseApiZod } from '#src/utils'

/**
 * Fathom AI requests a user may make per UTC day: Ask Fathom messages and
 * summary recreations share it (ADR 0030).
 */
const AI_DAILY_REQUEST_LIMIT = 7

const aiUsageDataSchema = z.object({
  limit: z.number().int().min(0),
  used: z.number().int().min(0),
  /** When the count starts over: the next UTC midnight. */
  resetsAt: z.iso.datetime()
})

const getAiUsageResponseSchema = _createResponseApiZod(aiUsageDataSchema)

type AiUsage = z.infer<typeof aiUsageDataSchema>

type GetAiUsageResponse = z.infer<typeof getAiUsageResponseSchema>

export { AI_DAILY_REQUEST_LIMIT, getAiUsageResponseSchema }
export type { AiUsage, GetAiUsageResponse }
