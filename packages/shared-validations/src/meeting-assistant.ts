import { z } from 'zod/v4'

import {
  meetingActionItemSchema,
  meetingHighlightSchema,
  meetingScratchpadEntrySchema,
  meetingTimestampSecSchema,
  meetingTranscriptTurnSchema
} from './meeting.js'

/** Most turns one getTranscriptTurns call returns. */
const MEETING_ASSISTANT_MAX_TURNS = 60

const MEETING_ASSISTANT_NOTE_KINDS = [
  'actionItems',
  'decisions',
  'openQuestions',
  'highlights',
  'scratchpad'
] as const

const _meetingIdInputSchema = z
  .string()
  .trim()
  .min(1)
  .describe('Meeting ID from a tool result or the conversation context.')

const _turnIndexInputSchema = meetingTranscriptTurnSchema.shape.turnIndex

const _meetingRefSchema = z.object({
  meetingId: z.string(),
  meetingTitle: z.string(),
  /** In the user's time zone, with its offset. */
  meetingStartTime: z.iso.datetime({ offset: true })
})

const _turnRangeSchema = z.object({
  startTurnIndex: _turnIndexInputSchema,
  endTurnIndex: _turnIndexInputSchema
})

const _turnSchema = meetingTranscriptTurnSchema.pick({
  turnIndex: true,
  startSec: true,
  speaker: true,
  text: true
})

const _timedTextSchema = z.object({
  text: z.string(),
  timestampSec: meetingTimestampSecSchema
})

const meetingAssistantToolSchemas = {
  searchMeetingSummaries: {
    input: z.object({
      query: z
        .string()
        .trim()
        .min(1)
        .max(500)
        .describe('The topic to find, in natural language.')
    }),
    output: z.object({
      sections: z.array(
        _meetingRefSchema.extend(_turnRangeSchema.shape).extend({
          title: z.string(),
          gist: z.string(),
          summary: z.string(),
          startSec: z.number()
        })
      )
    })
  },
  getMeetingSummary: {
    input: z.object({ meetingId: _meetingIdInputSchema }),
    output: z.object({
      meeting: _meetingRefSchema
        .extend({
          summary: z.string().nullable(),
          sections: z.array(
            _turnRangeSchema.extend({ title: z.string(), gist: z.string() })
          )
        })
        .nullable()
    })
  },
  getTranscriptTurns: {
    input: z.object({
      meetingId: _meetingIdInputSchema,
      startTurnIndex: _turnIndexInputSchema,
      endTurnIndex: _turnIndexInputSchema.describe(
        `Inclusive. At most ${MEETING_ASSISTANT_MAX_TURNS} turns are returned.`
      )
    }),
    output: z.object({ turns: z.array(_turnSchema) })
  },
  searchTranscriptTurns: {
    input: z.object({
      query: z
        .string()
        .trim()
        .min(1)
        .max(200)
        .describe('Exact words, names or numbers that were said.')
    }),
    output: z.object({
      turns: z.array(_meetingRefSchema.extend(_turnSchema.shape))
    })
  },
  getMeetingNotes: {
    input: z.object({
      meetingId: _meetingIdInputSchema,
      kinds: z
        .array(z.enum(MEETING_ASSISTANT_NOTE_KINDS))
        .min(1)
        .describe(
          'Only the lists the question needs. highlights and scratchpad are notes the user took during the meeting.'
        )
    }),
    output: z.object({
      meeting: _meetingRefSchema
        .extend({
          actionItems: z
            .array(
              meetingActionItemSchema
                .omit({ id: true })
                .extend({ owner: z.string().nullable() })
            )
            .optional(),
          decisions: z.array(_timedTextSchema).optional(),
          openQuestions: z.array(_timedTextSchema).optional(),
          highlights: z
            .array(meetingHighlightSchema.omit({ id: true }))
            .optional(),
          scratchpad: z
            .array(
              meetingScratchpadEntrySchema.pick({
                timestampSec: true,
                text: true
              })
            )
            .optional()
        })
        .nullable()
    })
  }
}

type _ToolSchemas = typeof meetingAssistantToolSchemas

type MeetingAssistantToolName = keyof _ToolSchemas

type MeetingAssistantToolInput<Name extends MeetingAssistantToolName> = z.infer<
  _ToolSchemas[Name]['input']
>

type MeetingAssistantToolOutput<Name extends MeetingAssistantToolName> =
  z.infer<_ToolSchemas[Name]['output']>

/** The tools' parts in the assistant's UI messages. */
type MeetingAssistantUITools = {
  [Name in MeetingAssistantToolName]: {
    input: MeetingAssistantToolInput<Name>
    output: MeetingAssistantToolOutput<Name>
  }
}

export {
  MEETING_ASSISTANT_MAX_TURNS,
  MEETING_ASSISTANT_NOTE_KINDS,
  meetingAssistantToolSchemas
}
export type {
  MeetingAssistantToolInput,
  MeetingAssistantToolName,
  MeetingAssistantToolOutput,
  MeetingAssistantUITools
}
