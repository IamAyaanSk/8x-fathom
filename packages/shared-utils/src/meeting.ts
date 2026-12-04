import {
  meetingBaasChatMessagesFileSchema,
  meetingBaasOutputTranscriptionSchema,
  BAAS_LIVE_STATUSES,
  BAAS_STATUS_CODE_MAP,
  type BaasLiveStatus,
  type BaasStatusCode,
  type BaasStatusToProcess,
  type MeetingFailureReason,
  type MeetingProcessingStatus,
  type UIMeetStatus
} from '@repo/shared-validations/meeting'
import { DateTime } from 'luxon'

import { MEETING_CAPTURE_LEAD_MS } from './constants.js'

function _isBaasStatusCode(code: string): code is BaasStatusCode {
  return Object.hasOwn(BAAS_STATUS_CODE_MAP, code)
}

/** Our bot status for a MeetingBaas status code, or undefined if unknown. */
function mapBaasStatusCode(code: string): BaasStatusToProcess | undefined {
  return _isBaasStatusCode(code) ? BAAS_STATUS_CODE_MAP[code] : undefined
}

function isBaasLiveStatus(
  status: BaasStatusToProcess | null
): status is BaasLiveStatus {
  return BAAS_LIVE_STATUSES.some((liveStatus) => liveStatus === status)
}

/**
 * The live statuses a bot may move to `target` from. Statuses only move
 * forward; `completed` and `failed` are reachable from every live status.
 * Callers also allow `baasStatus = null` (no status received yet).
 */
function getBaasStatusPredecessors(
  target: BaasStatusToProcess
): BaasLiveStatus[] {
  if (!isBaasLiveStatus(target)) {
    return [...BAAS_LIVE_STATUSES]
  }
  return BAAS_LIVE_STATUSES.slice(0, BAAS_LIVE_STATUSES.indexOf(target))
}

const _SOFT_DELETABLE_BAAS_STATUSES = new Set<BaasStatusToProcess>([
  'joining',
  'in_waiting_room',
  'failed'
])

type CanSoftDeleteMeetingArgs = {
  baasStatus: BaasStatusToProcess | null
  processingStatus: MeetingProcessingStatus
  recordingStartedAt: Date | null
}

/** A meeting may be soft deleted only if nothing was recorded or processed. */
function canSoftDeleteMeeting({
  baasStatus,
  processingStatus,
  recordingStartedAt
}: CanSoftDeleteMeetingArgs): boolean {
  if (recordingStartedAt !== null || processingStatus !== 'idle') {
    return false
  }
  return baasStatus === null || _SOFT_DELETABLE_BAAS_STATUSES.has(baasStatus)
}

type GetMeetingUiStatusArgs = {
  baasStatus: BaasStatusToProcess | null
  processingStatus: MeetingProcessingStatus
  recordingStartedAt: Date | null
}

function getMeetingUiStatus({
  baasStatus,
  processingStatus,
  recordingStartedAt
}: GetMeetingUiStatusArgs): UIMeetStatus {
  if (processingStatus === 'ready') return 'ready'

  if (processingStatus === 'failed') return 'failed_processing'

  if (processingStatus !== 'idle') return 'call_ended_processing'

  switch (baasStatus) {
    case null:
      return 'starting_soon'
    case 'joining':
      return 'joining'
    case 'in_waiting_room':
      return 'in_waiting_room'
    case 'in_call_recording':
      return 'in_call_recording'
    case 'transcribing':
      return 'transcribing'
    // Unreachable: completion moves processing to `importing` in one write.
    case 'completed':
      return 'call_ended_processing'
    case 'failed':
      return recordingStartedAt ? 'failed_during_call' : 'failed_to_join'
  }
}

/** MeetingBaas codes that fail a bot. */
type _BaasFailureCode = {
  [Code in BaasStatusCode]: (typeof BAAS_STATUS_CODE_MAP)[Code] extends 'failed'
    ? Code
    : never
}[BaasStatusCode]

/**
 * Failure codes this app writes itself: `stale` from the bot reconciler,
 * `create_bot_<http status>` from dispatch.
 */
type _OwnFailureCode = 'stale' | `create_bot_${number}`

// Keys are checked against the known failure codes; lookups take any string.
const _FAILURE_REASON_BY_STATUS_CODE: ReadonlyMap<
  string,
  MeetingFailureReason
> = new Map<_BaasFailureCode | _OwnFailureCode, MeetingFailureReason>([
  ['bot_rejected', 'not_admitted'],
  ['waiting_room_timeout', 'not_admitted'],
  ['bot_removed', 'removed'],
  ['bot_removed_too_early', 'removed'],
  ['invalid_meeting_url', 'invalid_link'],
  ['create_bot_400', 'invalid_link'],
  ['create_bot_422', 'invalid_link'],
  ['MEET_LOGIN_UNAVAILABLE', 'sign_in_required'],
  ['MEET_LOGIN_REQUIRED', 'sign_in_required'],
  ['MEET_LOGIN_FAILED_SAML_REJECTED', 'sign_in_required'],
  ['MEET_LOGIN_FAILED_TIMEOUT', 'sign_in_required'],
  ['stale', 'timed_out']
])

type GetMeetingFailureReasonArgs = {
  baasStatus: BaasStatusToProcess | null
  baasStatusCode: string | null
}

/**
 * A user-facing reason for a failed bot, or null when there is none to tell.
 * The raw status code is never sent to the client.
 */
function getMeetingFailureReason({
  baasStatus,
  baasStatusCode
}: GetMeetingFailureReasonArgs): MeetingFailureReason | null {
  if (baasStatus !== 'failed' || !baasStatusCode) return null
  return _FAILURE_REASON_BY_STATUS_CODE.get(baasStatusCode) ?? null
}

const _ACTIVE_BOT_UI_STATUSES = new Set<UIMeetStatus>([
  'joining',
  'in_waiting_room',
  'in_call_recording',
  'transcribing',
  'call_ended_processing'
])

function isActiveMeetingBotUiPhase(status: UIMeetStatus): boolean {
  return _ACTIVE_BOT_UI_STATUSES.has(status)
}

const _FAILED_UI_STATUSES = new Set<UIMeetStatus>([
  'failed_to_join',
  'failed_during_call',
  'failed_processing'
])

function isFailedMeetingUiPhase(status: UIMeetStatus): boolean {
  return _FAILED_UI_STATUSES.has(status)
}

const _MEETING_BOT_UI_LABELS: Record<UIMeetStatus, string> = {
  starting_soon: 'Starting soon',
  joining: 'Joining…',
  in_waiting_room: 'In waiting room…',
  in_call_recording: 'In call — recording',
  transcribing: 'Transcribing…',
  call_ended_processing: 'Call ended, processing…',
  ready: 'Ready',
  failed_to_join: 'Failed to join',
  failed_during_call: 'Recording stopped',
  failed_processing: 'Failed processing'
}

const _MEETING_FAILURE_REASON_LABELS: Record<MeetingFailureReason, string> = {
  not_admitted: 'Not admitted to the call',
  removed: 'Removed from the call',
  invalid_link: 'Invalid meeting link',
  sign_in_required: 'Meeting requires sign-in',
  timed_out: 'Bot stopped responding'
}

type GetMeetingBotUiLabelArgs = {
  uiPhase: UIMeetStatus
  failureReason: MeetingFailureReason | null
}

function getMeetingBotUiLabel({
  uiPhase,
  failureReason
}: GetMeetingBotUiLabelArgs): string {
  const label = _MEETING_BOT_UI_LABELS[uiPhase]
  if (!failureReason) return label
  return `${label} · ${_MEETING_FAILURE_REASON_LABELS[failureReason]}`
}

function _parseStartMs(startTimeIso: string): number | null {
  const dt = DateTime.fromISO(startTimeIso)
  return dt.isValid ? dt.toMillis() : null
}

function isInBotJoiningSoonWindow(
  startTimeIso: string,
  nowMs = DateTime.now().toMillis()
): boolean {
  const startMs = _parseStartMs(startTimeIso)
  if (startMs == null) {
    return false
  }
  return nowMs >= startMs - MEETING_CAPTURE_LEAD_MS && nowMs < startMs
}

function isMeetingEnded(
  endTimeIso: string,
  nowMs = DateTime.now().toMillis()
): boolean {
  const dt = DateTime.fromISO(endTimeIso)
  if (!dt.isValid) {
    return true
  }
  return dt.toMillis() <= nowMs
}

function isManualCaptureAllowed(
  startTimeIso: string,
  nowMs = DateTime.now().toMillis()
): boolean {
  const startMs = _parseStartMs(startTimeIso)
  if (startMs == null) {
    return false
  }
  return nowMs < startMs - MEETING_CAPTURE_LEAD_MS || nowMs >= startMs
}

function formatMeetingBaasTranscriptForAgent(rawTranscript: string) {
  const parsedTranscript = meetingBaasOutputTranscriptionSchema.parse(
    JSON.parse(rawTranscript)
  )

  const lines = [...parsedTranscript.result.utterances]
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
    .map((utterance) => {
      const text = utterance.text.trim()
      if (!text) return null

      const speaker = utterance.speaker?.trim()
      return speaker ? `${speaker}: ${text}` : text
    })
    .filter((line) => line !== null)

  if (!lines.length) {
    return 'Meeting transcript has no utterances'
  }

  return lines.join('\n')
}

function getMeetingTranscriptData(rawTranscript: string) {
  let parsedJson: unknown
  try {
    parsedJson =
      typeof rawTranscript === 'string'
        ? JSON.parse(rawTranscript)
        : rawTranscript
  } catch {
    return {
      durationSec: null,
      lines: []
    }
  }

  const parseResult = meetingBaasOutputTranscriptionSchema.safeParse(parsedJson)
  if (!parseResult.success) {
    return {
      durationSec: null,
      lines: []
    }
  }

  const parsedTranscript = parseResult.data
  const utterances = parsedTranscript.result?.utterances ?? []
  const lines = [...utterances]
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0))
    .map((utterance) => {
      const text = utterance.text?.trim() ?? ''
      if (!text) return null

      return {
        startSec: utterance.start ?? 0,
        endSec: utterance.end ?? utterance.start ?? 0,
        speaker: utterance.speaker?.trim() ?? null,
        text
      }
    })
    .filter((line): line is NonNullable<typeof line> => line !== null)

  return {
    durationSec: parsedTranscript.result?.total_duration ?? null,
    lines
  }
}

function getMeetingChatMessagesData(rawChatMessages: string) {
  const parsed = meetingBaasChatMessagesFileSchema.parse(
    JSON.parse(rawChatMessages)
  )

  return [...parsed]
    .sort(
      (a, b) =>
        DateTime.fromISO(a.timestamp).toMillis() -
        DateTime.fromISO(b.timestamp).toMillis()
    )
    .map((message) => ({
      baasMessageId: message.message_id,
      senderName: message.sender_name,
      baasSenderId: message.sender_id ?? null,
      text: message.text,
      sentAt: DateTime.fromISO(message.timestamp).toJSDate()
    }))
}

function isParticipantBot(name: string) {
  const lowercasedName = name.toLowerCase()
  const isNoteTakerInName = lowercasedName.includes('notetaker')
  const isBotInName =
    lowercasedName.includes('8x') ||
    lowercasedName.includes('bot') ||
    lowercasedName.includes('meetingbaas')

  if (isNoteTakerInName || isBotInName) return true

  return false
}

export {
  mapBaasStatusCode,
  isBaasLiveStatus,
  getBaasStatusPredecessors,
  canSoftDeleteMeeting,
  getMeetingChatMessagesData,
  getMeetingTranscriptData,
  getMeetingUiStatus,
  getMeetingFailureReason,
  formatMeetingBaasTranscriptForAgent,
  isParticipantBot,
  isInBotJoiningSoonWindow,
  isMeetingEnded,
  isManualCaptureAllowed,
  isActiveMeetingBotUiPhase,
  isFailedMeetingUiPhase,
  getMeetingBotUiLabel
}
