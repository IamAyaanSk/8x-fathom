import {
  applyBotStatusChange,
  findMeetingForBot,
  markBotCompleted,
  markBotFailed
} from '@repo/meeting-dispatch'
import { parseValidDate } from '@repo/shared-utils/date'
import { isBaasLiveStatus, mapBaasStatusCode } from '@repo/shared-utils/meeting'
import {
  meetingBaasWebhookEventSchema,
  meetingBaasWebhookHeadersSchema
} from '@repo/shared-validations/meeting'
import type { NextFunction, Request, Response } from 'express'
import { Webhook } from 'svix'

import { env } from '#src/env'
import { HttpError } from '#src/v1/errors/http-error'

const postMeetingBaasWebhookController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const rawBody = req.rawBody
    if (!rawBody) {
      throw new HttpError(401, 'Unauthorized')
    }

    const headersResult = meetingBaasWebhookHeadersSchema.safeParse(req.headers)
    if (!headersResult.success) {
      throw new HttpError(401, 'Unauthorized')
    }

    try {
      new Webhook(env.MEETINGBAAS_WEBHOOK_SECRET).verify(
        rawBody,
        headersResult.data
      )
    } catch {
      throw new HttpError(401, 'Unauthorized')
    }

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      throw new HttpError(400, 'Invalid JSON payload')
    }

    const parsed = meetingBaasWebhookEventSchema.safeParse(payload)
    if (!parsed.success) {
      res.status(200).json({ success: true, message: 'Ignored' })
      return
    }

    const event = parsed.data
    const botId = event.data.bot_id

    const meeting = await findMeetingForBot(botId, event.extra?.meetingId)
    if (!meeting) {
      res.status(200).json({ success: true, message: 'Ignored' })
      return
    }

    if (event.event === 'bot.status_change') {
      const { code, start_time, created_at } = event.data.status
      const status = mapBaasStatusCode(code)

      if (!status) {
        console.warn(`Unknown MeetingBaas status code "${code}" for ${botId}`)
      }

      // Completion and failure only come from bot.completed / bot.failed: a
      // failure-looking status_change may still be followed by retrying.
      if (!status || !isBaasLiveStatus(status)) {
        res.status(200).json({ success: true, message: 'Ignored' })
        return
      }

      await applyBotStatusChange({
        meetingId: meeting.id,
        botId,
        status,
        code,
        recordingStartedAt:
          parseValidDate(start_time) ?? parseValidDate(created_at) ?? new Date()
      })

      res.status(200).json({ success: true, message: 'OK' })
      return
    }

    if (event.event === 'bot.completed') {
      await markBotCompleted({
        meetingId: meeting.id,
        botId,
        artifacts: {
          video: event.data.video,
          transcription: event.data.transcription,
          rawTranscription: event.data.raw_transcription,
          audio: event.data.audio,
          chatMessages: event.data.chat_messages
        },
        participants: event.data.participants ?? []
      })

      res.status(200).json({ success: true, message: 'OK' })
      return
    }

    await markBotFailed({
      meetingId: meeting.id,
      botId,
      code: event.data.error_code ?? 'failed'
    })

    res.status(200).json({ success: true, message: 'OK' })
  } catch (error) {
    next(error)
  }
}

export { postMeetingBaasWebhookController }
