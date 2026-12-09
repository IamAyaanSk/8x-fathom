import {
  AI_DAILY_REQUEST_LIMIT,
  type AiUsage
} from '@repo/api-contract/v1/meeting/ai-usage'
import { prisma } from '@repo/db'

const _DAY_MS = 24 * 60 * 60 * 1000

const AI_DAILY_LIMIT_REACHED_MESSAGE = `You have used today's ${AI_DAILY_REQUEST_LIMIT} Fathom AI requests. Contact ayaan.dev for higher limits.`

/** The current UTC day at midnight, and the next one. */
function _utcDay(now: Date) {
  const day = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  )
  return { day, nextDay: new Date(day.getTime() + _DAY_MS) }
}

async function getAiUsage(userId: string): Promise<AiUsage> {
  const { day, nextDay } = _utcDay(new Date())
  const usage = await prisma.aiDailyUsage.findUnique({
    where: { userId_day: { userId, day } },
    select: { requestCount: true }
  })

  return {
    limit: AI_DAILY_REQUEST_LIMIT,
    used: Math.min(usage?.requestCount ?? 0, AI_DAILY_REQUEST_LIMIT),
    resetsAt: nextDay.toISOString()
  }
}

/**
 * Counts one request against the user's daily Fathom AI limit (ADR 0030).
 * Returns false, counting nothing, once the limit is used up. A single
 * statement, so parallel requests cannot pass the limit together.
 */
async function claimAiRequest(userId: string): Promise<boolean> {
  // A date string, not a Date: casting a timestamp to date would use the
  // session's time zone.
  const dayKey = _utcDay(new Date()).day.toISOString().slice(0, 10)

  const rows = await prisma.$queryRaw<{ requestCount: number }[]>`
    INSERT INTO "ai_daily_usage" ("userId", "day", "requestCount")
    VALUES (${userId}, ${dayKey}::date, 1)
    ON CONFLICT ("userId", "day") DO UPDATE
      SET "requestCount" = "ai_daily_usage"."requestCount" + 1
      WHERE "ai_daily_usage"."requestCount" < ${AI_DAILY_REQUEST_LIMIT}
    RETURNING "requestCount"
  `

  return rows.length > 0
}

export { AI_DAILY_LIMIT_REACHED_MESSAGE, claimAiRequest, getAiUsage }
