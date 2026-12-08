import {
  meetingAssistantToolSchemas,
  type MeetingAssistantToolInput,
  type MeetingAssistantToolName,
  type MeetingAssistantToolOutput
} from '@repo/shared-validations/meeting-assistant'
import { tool, type Tool } from 'ai'

import { markActiveToolCallAsRetriever } from '../telemetry.js'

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

/** Runs a read as a tool's `execute`, filed in traces as a retriever. */
function _asRetriever<Input, Output>(
  read: (input: Input) => Promise<Output>
): (input: Input) => Promise<Output> {
  return (input) => {
    markActiveToolCallAsRetriever()
    return read(input)
  }
}

function createMeetingAssistantTools(
  deps: MeetingAssistantToolDeps
): MeetingAssistantTools {
  return {
    searchMeetingSummaries: tool({
      description:
        "Find which meetings and sections covered a topic, across all of the user's meetings. Returns section summaries with their turn ranges.",
      inputSchema: meetingAssistantToolSchemas.searchMeetingSummaries.input,
      execute: _asRetriever(deps.searchMeetingSummaries)
    }),
    getMeetingSummary: tool({
      description:
        "Get one meeting's summary and its section outline with turn ranges.",
      inputSchema: meetingAssistantToolSchemas.getMeetingSummary.input,
      execute: _asRetriever(deps.getMeetingSummary)
    }),
    getTranscriptTurns: tool({
      description:
        'Read the exact words said in a turn range of one meeting. Use for quotes or details that summaries and notes lack.',
      inputSchema: meetingAssistantToolSchemas.getTranscriptTurns.input,
      execute: _asRetriever(deps.getTranscriptTurns)
    }),
    searchTranscriptTurns: tool({
      description:
        "Find turns that contain specific words, names or numbers, across all of the user's meetings.",
      inputSchema: meetingAssistantToolSchemas.searchTranscriptTurns.input,
      execute: _asRetriever(deps.searchTranscriptTurns)
    }),
    getMeetingNotes: tool({
      description:
        "Get one meeting's action items, decisions, open questions, and the user's own highlights and scratchpad notes.",
      inputSchema: meetingAssistantToolSchemas.getMeetingNotes.input,
      execute: _asRetriever(deps.getMeetingNotes)
    })
  }
}

export { createMeetingAssistantTools }
export type { MeetingAssistantToolDeps, MeetingAssistantTools }
