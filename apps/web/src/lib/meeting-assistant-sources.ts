import type {
  MeetingAssistantToolName,
  MeetingAssistantUITools
} from '@repo/shared-validations/meeting-assistant'
import { getStaticToolName, isStaticToolUIPart, type ToolUIPart } from 'ai'

import type { MeetingAssistantUIMessage } from '#lib/meeting-assistant-api'

type MeetingAssistantToolPart = ToolUIPart<MeetingAssistantUITools>

type MeetingAssistantMeetingRef = {
  meetingTitle: string
  /** ISO time in the user's time zone. */
  meetingStartTime: string
}

/** Meetings the tools returned, by ID. */
type MeetingAssistantMeetingRefs = Map<string, MeetingAssistantMeetingRef>

type MeetingAssistantSource = MeetingAssistantMeetingRef & {
  meetingId: string
  /** Moments the tools pointed to, in seconds, earliest first. */
  timestampsSec: number[]
}

type MeetingAssistantStep = {
  id: string
  label: string
  /** The search query or the meeting read, when known. */
  detail: string | null
  status: 'running' | 'done' | 'error'
}

const _MAX_SOURCE_TIMESTAMPS = 3

const _STEP_LABELS: Record<
  MeetingAssistantToolName,
  { running: string; done: string }
> = {
  searchMeetingSummaries: {
    running: 'Searching your meetings',
    done: 'Searched your meetings'
  },
  searchTranscriptTurns: {
    running: 'Searching transcripts',
    done: 'Searched transcripts'
  },
  getMeetingSummary: {
    running: 'Reading the summary',
    done: 'Read the summary'
  },
  getMeetingNotes: { running: 'Reading the notes', done: 'Read the notes' },
  getTranscriptTurns: {
    running: 'Reading the transcript',
    done: 'Read the transcript'
  }
}

function getAssistantToolParts(
  message: MeetingAssistantUIMessage
): MeetingAssistantToolPart[] {
  return message.parts.filter(isStaticToolUIPart)
}

/** Every meeting the tools returned in the conversation. */
function collectMeetingRefs(
  messages: MeetingAssistantUIMessage[]
): MeetingAssistantMeetingRefs {
  const refs: MeetingAssistantMeetingRefs = new Map()

  function add(ref: MeetingAssistantMeetingRef & { meetingId: string }) {
    refs.set(ref.meetingId, {
      meetingTitle: ref.meetingTitle,
      meetingStartTime: ref.meetingStartTime
    })
  }

  for (const part of messages.flatMap(getAssistantToolParts)) {
    if (part.state !== 'output-available') {
      continue
    }
    switch (part.type) {
      case 'tool-searchMeetingSummaries':
        part.output.sections.forEach(add)
        break
      case 'tool-searchTranscriptTurns':
        part.output.turns.forEach(add)
        break
      case 'tool-getMeetingSummary':
      case 'tool-getMeetingNotes':
        if (part.output.meeting) {
          add(part.output.meeting)
        }
        break
      case 'tool-getTranscriptTurns':
        break
    }
  }

  return refs
}

/**
 * The meetings an answer drew on: those a tool read, or, when none was read,
 * those the searches found. Each carries the moments the tools pointed to.
 */
function collectAssistantSources(
  parts: MeetingAssistantToolPart[],
  refs: MeetingAssistantMeetingRefs
): MeetingAssistantSource[] {
  const readIds = new Set<string>()
  const searchedIds = new Set<string>()
  const moments = new Map<string, Set<number>>()

  function addMoment(meetingId: string, timestampSec: number) {
    const meetingMoments = moments.get(meetingId) ?? new Set<number>()
    meetingMoments.add(Math.floor(timestampSec))
    moments.set(meetingId, meetingMoments)
  }

  for (const part of parts) {
    if (part.state !== 'output-available') {
      continue
    }
    switch (part.type) {
      case 'tool-searchMeetingSummaries':
        for (const section of part.output.sections) {
          searchedIds.add(section.meetingId)
          addMoment(section.meetingId, section.startSec)
        }
        break
      case 'tool-searchTranscriptTurns':
        for (const turn of part.output.turns) {
          searchedIds.add(turn.meetingId)
          addMoment(turn.meetingId, turn.startSec)
        }
        break
      case 'tool-getMeetingSummary':
      case 'tool-getMeetingNotes':
        if (part.output.meeting) {
          readIds.add(part.output.meeting.meetingId)
        }
        break
      case 'tool-getTranscriptTurns': {
        readIds.add(part.input.meetingId)
        const firstTurn = part.output.turns[0]
        if (firstTurn) {
          addMoment(part.input.meetingId, firstTurn.startSec)
        }
        break
      }
    }
  }

  const sourceIds = readIds.size > 0 ? readIds : searchedIds

  return [...sourceIds].flatMap((meetingId) => {
    const ref = refs.get(meetingId)
    if (!ref) {
      return []
    }
    const timestampsSec = [...(moments.get(meetingId) ?? [])]
      .sort((left, right) => left - right)
      .slice(0, _MAX_SOURCE_TIMESTAMPS)

    return [{ meetingId, ...ref, timestampsSec }]
  })
}

function _stepDetail(
  part: MeetingAssistantToolPart,
  refs: MeetingAssistantMeetingRefs
): string | null {
  switch (part.type) {
    case 'tool-searchMeetingSummaries':
    case 'tool-searchTranscriptTurns':
      return part.input?.query ? `“${part.input.query}”` : null
    case 'tool-getMeetingSummary':
    case 'tool-getMeetingNotes':
    case 'tool-getTranscriptTurns': {
      const meetingId = part.input?.meetingId
      return meetingId ? (refs.get(meetingId)?.meetingTitle ?? null) : null
    }
  }
}

function describeAssistantStep(
  part: MeetingAssistantToolPart,
  refs: MeetingAssistantMeetingRefs
): MeetingAssistantStep {
  const labels = _STEP_LABELS[getStaticToolName<MeetingAssistantUITools>(part)]
  let status: MeetingAssistantStep['status'] = 'running'
  if (part.state === 'output-available') {
    status = 'done'
  } else if (part.state === 'output-error') {
    status = 'error'
  }

  return {
    id: part.toolCallId,
    label: status === 'running' ? labels.running : labels.done,
    detail: _stepDetail(part, refs),
    status
  }
}

export {
  collectAssistantSources,
  collectMeetingRefs,
  describeAssistantStep,
  getAssistantToolParts
}
export type {
  MeetingAssistantMeetingRefs,
  MeetingAssistantSource,
  MeetingAssistantStep,
  MeetingAssistantToolPart
}
