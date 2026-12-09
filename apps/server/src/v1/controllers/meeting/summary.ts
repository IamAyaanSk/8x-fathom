import { generateMeetingSummary } from '@repo/ai'
import {
  postMeetingSummaryGenerateRequestBodySchema,
  postMeetingSummaryGenerateRequestParamsSchema,
  type PostMeetingSummaryGenerateResponse
} from '@repo/api-contract/v1/meeting/summary'
import { prisma } from '@repo/db'
import type { NextFunction, Request, Response } from 'express'

import '#src/types/express'
import {
  AI_DAILY_LIMIT_REACHED_MESSAGE,
  claimAiRequest
} from '#src/services/ai-usage/index'
import { isDemoUserEmail } from '#src/services/demo/index'
import { HttpError } from '#src/v1/errors/http-error'

const postMeetingSummaryGenerateController = async (
  req: Request,
  res: Response<PostMeetingSummaryGenerateResponse>,
  next: NextFunction
) => {
  try {
    const userEmail = req.session!.user.email
    if (isDemoUserEmail(userEmail)) {
      throw new HttpError(403, 'Summary generation is disabled in demo mode')
    }

    const userId = req.session!.user.id

    const validatedParams =
      postMeetingSummaryGenerateRequestParamsSchema.safeParse(req.params)
    if (!validatedParams.success) {
      throw new HttpError(400, 'Invalid request parameters')
    }

    const { meetingId } = validatedParams.data

    const bodyResult = postMeetingSummaryGenerateRequestBodySchema.safeParse(
      req.body
    )
    if (!bodyResult.success) {
      throw new HttpError(400, 'Invalid summary generation request')
    }

    const meeting = await prisma.meeting.findFirst({
      where: { deletedAt: null, id: meetingId, userId },
      select: {
        id: true,
        title: true,
        sections: {
          orderBy: { sectionIndex: 'asc' },
          select: { title: true, gist: true, type: true, summary: true }
        },
        actionItems: {
          orderBy: { timestampSec: 'asc' },
          select: { owner: true, text: true }
        },
        decisions: {
          orderBy: { timestampSec: 'asc' },
          select: { text: true }
        },
        openQuestions: {
          orderBy: { timestampSec: 'asc' },
          select: { text: true }
        }
      }
    })

    if (!meeting) {
      throw new HttpError(404, 'Meeting not found')
    }

    // The summary is written from section notes. Meetings still processing
    // and meetings processed before ADR 0016 have none.
    if (meeting.sections.length === 0) {
      throw new HttpError(409, 'Meeting notes are not available yet')
    }

    // Counted last, so a request rejected above does not use up a request.
    const claimed = await claimAiRequest(userId)
    if (!claimed) {
      throw new HttpError(429, AI_DAILY_LIMIT_REACHED_MESSAGE)
    }

    const { template, detail } = bodyResult.data

    const { summary } = await generateMeetingSummary({
      meetingTitle: meeting.title,
      template,
      additionalDirections: detail,
      sections: meeting.sections,
      actionItems: meeting.actionItems,
      decisions: meeting.decisions,
      openQuestions: meeting.openQuestions
    })

    await prisma.meeting.update({
      where: { id: meeting.id },
      data: { summary, summaryTemplate: template }
    })

    res.json({
      success: true,
      message: 'Meeting summary generated successfully',
      data: { summary }
    })
  } catch (error) {
    next(error)
  }
}

export { postMeetingSummaryGenerateController }
