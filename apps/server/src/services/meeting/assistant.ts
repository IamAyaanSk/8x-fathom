import { embeddingToPgVectorLiteral, generateEmbedding } from '@repo/ai'
import { prisma, type Prisma } from '@repo/db'
import { dateToZonedIso } from '@repo/shared-utils/date'
import {
  MEETING_ASSISTANT_MAX_TURNS,
  type MeetingAssistantToolInput,
  type MeetingAssistantToolOutput
} from '@repo/shared-validations/meeting-assistant'

const _SECTION_SEARCH_LIMIT = 6
/** Cosine similarity a section summary needs to be returned. */
const _MIN_SECTION_SIMILARITY = 0.4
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

/** Who is asking: reads are limited to their meetings, times use their zone. */
type MeetingAssistantScope = {
  userId: string
  timeZone: string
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
  { userId, timeZone }: MeetingAssistantScope,
  { query }: MeetingAssistantToolInput<'searchMeetingSummaries'>
): Promise<MeetingAssistantToolOutput<'searchMeetingSummaries'>> {
  const { embedding } = await generateEmbedding(query)
  const vector = embeddingToPgVectorLiteral(embedding)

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
      AND 1 - (s.embedding <=> ${vector}::vector) > ${_MIN_SECTION_SIMILARITY}
    ORDER BY s.embedding <=> ${vector}::vector
    LIMIT ${_SECTION_SEARCH_LIMIT}
  `

  return {
    sections: rows.map((row) => ({
      ...row,
      meetingStartTime: dateToZonedIso(row.meetingStartTime, timeZone)
    }))
  }
}

async function getMeetingSummary(
  { userId, timeZone }: MeetingAssistantScope,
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
      meetingStartTime: dateToZonedIso(meeting.startTime, timeZone),
      summary: meeting.summary,
      sections: meeting.sections
    }
  }
}

async function getTranscriptTurns(
  { userId }: MeetingAssistantScope,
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
  { userId, timeZone }: MeetingAssistantScope,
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
      meetingStartTime: dateToZonedIso(meeting.startTime, timeZone)
    }))
  }
}

async function getMeetingNotes(
  { userId, timeZone }: MeetingAssistantScope,
  { meetingId, kinds }: MeetingAssistantToolInput<'getMeetingNotes'>
): Promise<MeetingAssistantToolOutput<'getMeetingNotes'>> {
  const meeting = await prisma.meeting.findFirst({
    where: { ..._readyMeetingWhere(userId), id: meetingId },
    select: { title: true, startTime: true }
  })

  if (!meeting) {
    return { meeting: null }
  }

  // Only the lists asked for are read. The meeting check above scopes them.
  const where = { meetingId }
  const [actionItems, decisions, openQuestions, highlights, scratchpad] =
    await Promise.all([
      kinds.includes('actionItems')
        ? prisma.actionItem.findMany({
            where,
            orderBy: { timestampSec: 'asc' },
            select: {
              owner: true,
              text: true,
              timestampSec: true,
              completed: true
            }
          })
        : undefined,
      kinds.includes('decisions')
        ? prisma.meetingDecision.findMany({
            where,
            orderBy: { timestampSec: 'asc' },
            select: { text: true, timestampSec: true }
          })
        : undefined,
      kinds.includes('openQuestions')
        ? prisma.meetingOpenQuestion.findMany({
            where,
            orderBy: { timestampSec: 'asc' },
            select: { text: true, timestampSec: true }
          })
        : undefined,
      kinds.includes('highlights')
        ? prisma.highlight.findMany({
            where,
            orderBy: { timestampSec: 'asc' },
            select: { timestampSec: true, endTimestampSec: true, note: true }
          })
        : undefined,
      kinds.includes('scratchpad')
        ? prisma.scratchpadEntry.findMany({
            where,
            orderBy: { timestampSec: 'asc' },
            select: { timestampSec: true, text: true }
          })
        : undefined
    ])

  return {
    meeting: {
      meetingId,
      meetingTitle: meeting.title,
      meetingStartTime: dateToZonedIso(meeting.startTime, timeZone),
      actionItems,
      decisions,
      openQuestions,
      highlights,
      scratchpad
    }
  }
}

export {
  getMeetingNotes,
  getMeetingSummary,
  getTranscriptTurns,
  searchMeetingSummaries,
  searchTranscriptTurns
}
export type { MeetingAssistantScope }
