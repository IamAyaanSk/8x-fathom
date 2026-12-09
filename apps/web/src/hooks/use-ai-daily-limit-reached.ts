import { useAiUsageQuery } from '@repo/api-client/v1/meetings/hooks'
import type { AiUsage } from '@repo/api-contract/v1/meeting/ai-usage'

/**
 * Today's Fathom AI usage once the daily limit is used up, otherwise
 * undefined. The server enforces the limit (ADR 0030); this only lets the UI
 * explain it before a request is refused.
 */
function useAiDailyLimitReached({
  enabled
}: {
  enabled: boolean
}): AiUsage | undefined {
  const { data } = useAiUsageQuery({ enabled })
  const usage = data?.success === true ? data.data : undefined
  if (!usage || usage.used < usage.limit) {
    return undefined
  }
  return usage
}

export { useAiDailyLimitReached }
