import { createMeetingAssistantAgent } from '@repo/ai'
import { traceAssistantTurn } from '@repo/ai/telemetry'
import { postMeetingAssistantRequestBodySchema } from '@repo/api-contract/v1/meeting/assistant'
import { prisma } from '@repo/db'
import { pipeAgentUIStreamToResponse, validateUIMessages } from 'ai'
import type { NextFunction, Request, Response } from 'express'

import {
  AI_DAILY_LIMIT_REACHED_MESSAGE,
  claimAiRequest
} from '#src/services/ai-usage/index'
import { isDemoUserEmail } from '#src/services/demo/index'
import {
  getMeetingNotes,
  getMeetingSummary,
  getTranscriptTurns,
  searchMeetingSummaries,
  searchTranscriptTurns,
  type MeetingAssistantScope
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

    const { id: chatId, messages, timeZone } = bodyResult.data

    let validatedMessages: unknown[]

    try {
      validatedMessages = await validateUIMessages({ messages })
    } catch {
      throw new HttpError(400, 'Invalid chat messages')
    }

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

    // Counted last, so a request rejected above does not use up a message.
    const claimed = await claimAiRequest(userId)
    if (!claimed) {
      throw new HttpError(429, AI_DAILY_LIMIT_REACHED_MESSAGE)
    }

    const scope: MeetingAssistantScope = { userId, timeZone }
    const agent = createMeetingAssistantAgent({
      timeZone,
      deps: {
        searchMeetingSummaries: (input) => searchMeetingSummaries(scope, input),
        getMeetingSummary: (input) => getMeetingSummary(scope, input),
        getTranscriptTurns: (input) => getTranscriptTurns(scope, input),
        searchTranscriptTurns: (input) => searchTranscriptTurns(scope, input),
        getMeetingNotes: (input) => getMeetingNotes(scope, input)
      }
    })

    const abortController = new AbortController()

    req.on('close', () => {
      abortController.abort()
    })

    await traceAssistantTurn({ userId, chatId }, () =>
      pipeAgentUIStreamToResponse({
        response: res,
        agent,
        uiMessages: validatedMessages,
        sendReasoning: false,
        abortSignal: abortController.signal
      })
    )
  } catch (error) {
    next(error)
  }
}

export { postMeetingAssistantController }
