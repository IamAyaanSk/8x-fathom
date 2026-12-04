import type { MeetingListItem } from '@repo/api-client/v1/meetings/index'
import {
  isInBotJoiningSoonWindow,
  isManualCaptureAllowed,
  isMeetingEnded
} from '@repo/shared-utils/meeting'

const CAPTURE_HINT =
  'Use this to start capture now for this meet by sending bot.'
const CAPTURE_JOINING_HINT =
  'It may take up to 5 minutes for the bot to join the meeting.'
const CAPTURE_STARTED_LABEL = 'Capture started'
const RETRY_HINT = 'Send a new bot to this call.'
const RECORDING_STOPPED_HINT =
  'The bot stopped during this call, so it cannot be recorded again.'

type UpcomingMeetingCaptureUi = {
  canCapture: boolean
  tooltip: string
  ariaLabel: string
}

function getUpcomingMeetingCaptureUi({
  meeting,
  nowMs,
  isCapturing
}: {
  meeting: MeetingListItem
  nowMs: number
  isCapturing: boolean
}): UpcomingMeetingCaptureUi {
  const failedJoin = meeting.uiPhase === 'failed_to_join'
  const hasBot = meeting.uiPhase !== 'starting_soon'
  const isJoining = meeting.uiPhase === 'joining'
  const botJoiningSoon = isInBotJoiningSoonWindow(meeting.startTime, nowMs)
  const manualCaptureAllowed = isManualCaptureAllowed(meeting.startTime, nowMs)
  const hasEnded = isMeetingEnded(meeting.endTime, nowMs)
  const canCapture =
    (failedJoin || !hasBot) &&
    (failedJoin || manualCaptureAllowed) &&
    !hasEnded &&
    !isCapturing

  if (failedJoin) {
    return {
      canCapture,
      tooltip: RETRY_HINT,
      ariaLabel: RETRY_HINT
    }
  }

  if (meeting.uiPhase === 'failed_during_call') {
    return {
      canCapture: false,
      tooltip: RECORDING_STOPPED_HINT,
      ariaLabel: RECORDING_STOPPED_HINT
    }
  }

  if (hasBot) {
    const tooltip = isJoining ? CAPTURE_JOINING_HINT : CAPTURE_STARTED_LABEL
    return {
      canCapture: false,
      tooltip,
      ariaLabel: tooltip
    }
  }

  if (botJoiningSoon || isJoining) {
    return {
      canCapture: false,
      tooltip: CAPTURE_JOINING_HINT,
      ariaLabel: CAPTURE_JOINING_HINT
    }
  }

  return {
    canCapture,
    tooltip: CAPTURE_HINT,
    ariaLabel: CAPTURE_HINT
  }
}

export { getUpcomingMeetingCaptureUi }
