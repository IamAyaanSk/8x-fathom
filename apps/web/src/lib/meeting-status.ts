import type { MeetingListItem } from '@repo/api-client/v1/meetings/index'
import { getMeetingBotUiLabel } from '@repo/shared-utils/meeting'

import { getMeetingDayGroupLabel } from '#lib/meeting-day-groups'

const _HOUR_MS = 60 * 60_000

function _formatStartsIn(diffMs: number): string {
  const totalMinutes = Math.floor(Math.max(0, diffMs) / 60_000)
  if (totalMinutes < 1) {
    return 'Starts in < 1m'
  }
  if (totalMinutes < 60) {
    return `Starts in ${totalMinutes}m`
  }

  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (minutes === 0) {
    return `Starts in ${hours}h`
  }
  return `Starts in ${hours}h ${minutes}m`
}

/**
 * The bot's status once one is sent; before that, a countdown to the start.
 */
function formatMeetingStartingIn(
  meeting: MeetingListItem,
  nowMs: number
): string {
  if (meeting.uiPhase !== 'starting_soon') {
    return getMeetingBotUiLabel(meeting)
  }

  const startMs = Date.parse(meeting.startTime)
  const endMs = Date.parse(meeting.endTime)
  if (nowMs >= endMs) {
    return 'Call ended'
  }
  if (nowMs >= startMs) {
    return 'Happening now'
  }
  return _formatStartsIn(startMs - nowMs)
}

/**
 * Like `formatMeetingStartingIn`, but a meeting an hour or more away on a
 * later day shows its day instead of a countdown.
 */
function getUpcomingMeetingStatus(
  meeting: MeetingListItem,
  nowMs: number
): string {
  const isLater =
    meeting.uiPhase === 'starting_soon' &&
    Date.parse(meeting.startTime) - nowMs >= _HOUR_MS
  if (!isLater) {
    return formatMeetingStartingIn(meeting, nowMs)
  }

  const dayLabel = getMeetingDayGroupLabel(meeting.startTime, nowMs)
  if (dayLabel === 'Today') {
    return formatMeetingStartingIn(meeting, nowMs)
  }
  if (dayLabel === 'Tomorrow') {
    return 'Scheduled for tomorrow'
  }
  return 'Scheduled'
}

export { formatMeetingStartingIn, getUpcomingMeetingStatus }
