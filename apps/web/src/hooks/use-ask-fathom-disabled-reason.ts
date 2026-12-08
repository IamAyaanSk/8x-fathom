import { useCalendarStatusQuery } from '@repo/api-client/v1/calendar/hooks'
import { useMeetingsCompletedQuery } from '@repo/api-client/v1/meetings/hooks'

import { useIsDemoUser } from '#hooks/use-is-demo'

/**
 * Why Ask Fathom is unavailable, or undefined when it can be used. The
 * assistant answers across all meetings, so it only needs one ready meeting
 * (ADR 0018), whichever page it is opened from.
 */
function useAskFathomDisabledReason(): string | undefined {
  const isDemo = useIsDemoUser()

  const { data: statusData } = useCalendarStatusQuery()
  const connected = statusData?.success === true && statusData.data.connected

  const { data: completedData, isPending: completedPending } =
    useMeetingsCompletedQuery({ enabled: connected || isDemo })

  if (isDemo) {
    return 'Fathom AI is unavailable for the demo account. Sign in with Google for complete access.'
  }
  if (!connected) {
    return 'Connect your calendar first.'
  }
  if (completedPending) {
    return 'AI is available after calls load.'
  }

  const meetings =
    completedData?.success === true ? completedData.data.meetings : []
  if (!meetings.some((meeting) => meeting.uiPhase === 'ready')) {
    return 'AI is available after at least one call is processed.'
  }

  return undefined
}

export { useAskFathomDisabledReason }
