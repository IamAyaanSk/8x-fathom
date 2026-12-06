import {
  createMeetingAssistantAgent,
  type MeetingAssistantContext
} from '@repo/ai'
import { postMeetingAssistantRequestBodySchema } from '@repo/api-contract/v1/meeting/assistant'
import { prisma } from '@repo/db'
import { pipeAgentUIStreamToResponse, validateUIMessages } from 'ai'
import type { NextFunction, Request, Response } from 'express'

import { isDemoUserEmail } from '#src/services/demo/index'
import {
  getMeetingNotes,
  getMeetingSummary,
  getTranscriptTurns,
  searchMeetingSummaries,
  searchTranscriptTurns
} from '#src/services/meeting/assistant'
import { HttpError } from '#src/v1/errors/http-error'

const postMeetingAssistantController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const userEmail = req.session!.user.email
    if (isDemoUserEmail(userEmail)) {
      throw new HttpError(403, 'Fathom AI is disabled in demo mode')
    }

    const userId = req.session!.user.id

    const bodyResult = postMeetingAssistantRequestBodySchema.safeParse(req.body)
    if (!bodyResult.success) {
      throw new HttpError(400, 'Invalid assistant request')
    }

    const { messages, meetingId } = bodyResult.data

    let validatedMessages: unknown[]

    try {
      validatedMessages = await validateUIMessages({ messages })
    } catch {
      throw new HttpError(400, 'Invalid chat messages')
    }

    let context: MeetingAssistantContext = { page: 'library' }

    if (meetingId) {
      const meeting = await prisma.meeting.findFirst({
        where: { deletedAt: null, id: meetingId, userId },
        select: { title: true, processingStatus: true }
      })

      if (!meeting) {
        throw new HttpError(404, 'Meeting not found')
      }

      if (meeting.processingStatus !== 'ready') {
        throw new HttpError(
          409,
          'Meeting transcripts are not ready for questions yet'
        )
      }

      context = {
        page: 'meeting-detail',
        meetingId,
        meetingTitle: meeting.title.trim() || 'Untitled meeting'
      }
    } else {
      const readyMeeting = await prisma.meeting.findFirst({
        where: { deletedAt: null, userId, processingStatus: 'ready' },
        select: { id: true }
      })

      if (!readyMeeting) {
        throw new HttpError(
          409,
          'No processed meetings are ready for questions yet'
        )
      }
    }

    const agent = createMeetingAssistantAgent({
      context,
      deps: {
        searchMeetingSummaries: (input) =>
          searchMeetingSummaries(userId, input),
        getMeetingSummary: (input) => getMeetingSummary(userId, input),
        getTranscriptTurns: (input) => getTranscriptTurns(userId, input),
        searchTranscriptTurns: (input) => searchTranscriptTurns(userId, input),
        getMeetingNotes: (input) => getMeetingNotes(userId, input)
      }
    })

    const abortController = new AbortController()

    req.on('close', () => {
      abortController.abort()
    })

    await pipeAgentUIStreamToResponse({
      response: res,
      agent,
      uiMessages: validatedMessages,
      sendReasoning: false,
      abortSignal: abortController.signal
    })
  } catch (error) {
    next(error)
  }
}

export { postMeetingAssistantController }
