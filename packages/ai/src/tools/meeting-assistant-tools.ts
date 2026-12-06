import {
  meetingAssistantToolSchemas,
  type MeetingAssistantToolInput,
  type MeetingAssistantToolName,
  type MeetingAssistantToolOutput
} from '@repo/shared-validations/meeting-assistant'
import { tool, type Tool } from 'ai'

/** The reads behind each tool, already scoped to the user. */
type MeetingAssistantToolDeps = {
  [Name in MeetingAssistantToolName]: (
    input: MeetingAssistantToolInput<Name>
  ) => Promise<MeetingAssistantToolOutput<Name>>
}

type MeetingAssistantTools = {
  [Name in MeetingAssistantToolName]: Tool<
    MeetingAssistantToolInput<Name>,
    MeetingAssistantToolOutput<Name>
  >
}

function createMeetingAssistantTools(
  deps: MeetingAssistantToolDeps
): MeetingAssistantTools {
  return {
    searchMeetingSummaries: tool({
      description:
        "Find which meetings and sections covered a topic, across all of the user's meetings. Returns section summaries with their turn ranges.",
      inputSchema: meetingAssistantToolSchemas.searchMeetingSummaries.input,
      execute: (input) => deps.searchMeetingSummaries(input)
    }),
    getMeetingSummary: tool({
      description:
        "Get one meeting's summary and its section outline with turn ranges.",
      inputSchema: meetingAssistantToolSchemas.getMeetingSummary.input,
      execute: (input) => deps.getMeetingSummary(input)
    }),
    getTranscriptTurns: tool({
      description:
        'Read the exact words said in a turn range of one meeting. Use for quotes or details that summaries and notes lack.',
      inputSchema: meetingAssistantToolSchemas.getTranscriptTurns.input,
      execute: (input) => deps.getTranscriptTurns(input)
    }),
    searchTranscriptTurns: tool({
      description:
        "Find turns that contain specific words, names or numbers, across all of the user's meetings.",
      inputSchema: meetingAssistantToolSchemas.searchTranscriptTurns.input,
      execute: (input) => deps.searchTranscriptTurns(input)
    }),
    getMeetingNotes: tool({
      description:
        "Get one meeting's action items, decisions, open questions, and the user's own highlights and scratchpad notes.",
      inputSchema: meetingAssistantToolSchemas.getMeetingNotes.input,
      execute: (input) => deps.getMeetingNotes(input)
    })
  }
}

export { createMeetingAssistantTools }
export type { MeetingAssistantToolDeps, MeetingAssistantTools }
