import { embeddingToPgVectorLiteral, generateEmbedding } from '@repo/ai'
import { prisma, type Prisma } from '@repo/db'
import {
  MEETING_ASSISTANT_MAX_TURNS,
  type MeetingAssistantToolInput,
  type MeetingAssistantToolOutput
} from '@repo/shared-validations/meeting-assistant'

const _SECTION_SEARCH_LIMIT = 6
const _TURN_SEARCH_LIMIT = 10
const _MAX_TURN_SEARCH_TERMS = 8

type _SectionSearchRow = {
  meetingId: string
  meetingTitle: string
  meetingStartTime: Date
  title: string
  gist: string
  summary: string
  startTurnIndex: number
  endTurnIndex: number
  startSec: number
}

/** The user's meetings the assistant may read. */
function _readyMeetingWhere(userId: string): Prisma.MeetingWhereInput {
  return { userId, deletedAt: null, processingStatus: 'ready' }
}

/**
 * The query's words as an OR tsquery, or null when it has none. Keeps only
 * letters and digits, so model input never breaks tsquery syntax.
 */
function _toTsQuery(query: string): string | null {
  const terms = query.match(/[\p{L}\p{N}]+/gu)
  if (!terms) {
    return null
  }
  return terms.slice(0, _MAX_TURN_SEARCH_TERMS).join(' | ')
}

async function searchMeetingSummaries(
  userId: string,
  { query }: MeetingAssistantToolInput<'searchMeetingSummaries'>
): Promise<MeetingAssistantToolOutput<'searchMeetingSummaries'>> {
  const { embedding } = await generateEmbedding(query)

  const rows = await prisma.$queryRaw<_SectionSearchRow[]>`
    SELECT
      m.id AS "meetingId",
      m.title AS "meetingTitle",
      m."startTime" AS "meetingStartTime",
      s.title,
      s.gist,
      s.summary,
      s."startTurnIndex",
      s."endTurnIndex",
      t."startSec"
    FROM "meeting_section" s
    INNER JOIN "meeting" m ON m.id = s."meetingId"
    INNER JOIN "transcript_turn" t
      ON t."meetingId" = s."meetingId" AND t."turnIndex" = s."startTurnIndex"
    WHERE m."userId" = ${userId}
      AND m."deletedAt" IS NULL
      AND m."processingStatus" = 'ready'
      AND s.embedding IS NOT NULL
    ORDER BY s.embedding <=> ${embeddingToPgVectorLiteral(embedding)}::vector
    LIMIT ${_SECTION_SEARCH_LIMIT}
  `

  return {
    sections: rows.map((row) => ({
      ...row,
      meetingStartTime: row.meetingStartTime.toISOString()
    }))
  }
}

async function getMeetingSummary(
  userId: string,
  { meetingId }: MeetingAssistantToolInput<'getMeetingSummary'>
): Promise<MeetingAssistantToolOutput<'getMeetingSummary'>> {
  const meeting = await prisma.meeting.findFirst({
    where: { ..._readyMeetingWhere(userId), id: meetingId },
    select: {
      title: true,
      startTime: true,
      summary: true,
      sections: {
        orderBy: { sectionIndex: 'asc' },
        select: {
          title: true,
          gist: true,
          startTurnIndex: true,
          endTurnIndex: true
        }
      }
    }
  })

  if (!meeting) {
    return { meeting: null }
  }

  return {
    meeting: {
      meetingId,
      meetingTitle: meeting.title,
      meetingStartTime: meeting.startTime.toISOString(),
      summary: meeting.summary,
      sections: meeting.sections
    }
  }
}

async function getTranscriptTurns(
  userId: string,
  {
    meetingId,
    startTurnIndex,
    endTurnIndex
  }: MeetingAssistantToolInput<'getTranscriptTurns'>
): Promise<MeetingAssistantToolOutput<'getTranscriptTurns'>> {
  const turns = await prisma.transcriptTurn.findMany({
    where: {
      meetingId,
      meeting: _readyMeetingWhere(userId),
      turnIndex: {
        gte: startTurnIndex,
        lte: Math.min(
          endTurnIndex,
          startTurnIndex + MEETING_ASSISTANT_MAX_TURNS - 1
        )
      }
    },
    orderBy: { turnIndex: 'asc' },
    select: { turnIndex: true, startSec: true, speaker: true, text: true }
  })

  return { turns }
}

async function searchTranscriptTurns(
  userId: string,
  { query }: MeetingAssistantToolInput<'searchTranscriptTurns'>
): Promise<MeetingAssistantToolOutput<'searchTranscriptTurns'>> {
  const search = _toTsQuery(query)
  if (!search) {
    return { turns: [] }
  }

  const turns = await prisma.transcriptTurn.findMany({
    where: { text: { search }, meeting: _readyMeetingWhere(userId) },
    orderBy: { _relevance: { fields: ['text'], search, sort: 'desc' } },
    take: _TURN_SEARCH_LIMIT,
    select: {
      turnIndex: true,
      startSec: true,
      speaker: true,
      text: true,
      meeting: { select: { id: true, title: true, startTime: true } }
    }
  })

  return {
    turns: turns.map(({ meeting, ...turn }) => ({
      ...turn,
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      meetingStartTime: meeting.startTime.toISOString()
    }))
  }
}

async function getMeetingNotes(
  userId: string,
  { meetingId, kinds }: MeetingAssistantToolInput<'getMeetingNotes'>
): Promise<MeetingAssistantToolOutput<'getMeetingNotes'>> {
  const timedTextSelect = {
    orderBy: { timestampSec: 'asc' },
    select: { text: true, timestampSec: true }
  } satisfies Prisma.MeetingDecisionFindManyArgs

  const meeting = await prisma.meeting.findFirst({
    where: { ..._readyMeetingWhere(userId), id: meetingId },
    select: {
      actionItems: {
        orderBy: { timestampSec: 'asc' },
        select: {
          owner: true,
          text: true,
          timestampSec: true,
          completed: true
        }
      },
      decisions: timedTextSelect,
      openQuestions: timedTextSelect,
      highlights: {
        orderBy: { timestampSec: 'asc' },
        select: { timestampSec: true, endTimestampSec: true, note: true }
      },
      scratchpadEntries: {
        orderBy: { timestampSec: 'asc' },
        select: { timestampSec: true, text: true }
      }
    }
  })

  if (!meeting) {
    return {}
  }

  const requested = new Set(kinds)

  return {
    actionItems: requested.has('actionItems') ? meeting.actionItems : undefined,
    decisions: requested.has('decisions') ? meeting.decisions : undefined,
    openQuestions: requested.has('openQuestions')
      ? meeting.openQuestions
      : undefined,
    highlights: requested.has('highlights') ? meeting.highlights : undefined,
    scratchpad: requested.has('scratchpad')
      ? meeting.scratchpadEntries
      : undefined
  }
}

export {
  getMeetingNotes,
  getMeetingSummary,
  getTranscriptTurns,
  searchMeetingSummaries,
  searchTranscriptTurns
}
