import { randomUUID } from 'node:crypto'

import { prisma, type BaasBotStatus } from '@repo/db'
import { createMeetingBaasClient } from '@repo/meeting-dispatch'
import { canSoftDeleteMeeting } from '@repo/shared-utils/meeting'
import { calendar_v3, google } from 'googleapis'
import { DateTime } from 'luxon'

import { env } from '#src/env'
import { getGoogleAccessTokenForUser } from '#src/services/google-account/index'
import {
  CALENDAR_SCOPE_MARKERS,
  CALENDAR_SYNC_WINDOW_DAYS,
  CALENDAR_WATCH_DURATION_MS,
  CALENDAR_WATCH_RENEW_BEFORE_MS,
  CALENDAR_WEBHOOK_PATH,
  PRIMARY_CALENDAR_ID
} from '#src/services/google-calendar/constants'
import {
  GoogleCalendarEventSchema,
  GoogleCalendarWatchResponseSchema
} from '#src/services/google-calendar/validations'
import { extractMeetingUrlFromGoogleEvent } from '#src/services/meeting/index'

/** Meeting fields owned by calendar sync. */
type CalendarEventFields = {
  title: string
  startTime: Date
  endTime: Date
  meetingUrl: string
  htmlLink: string | null
}

function _hasCalendarEventChanged(
  current: CalendarEventFields,
  next: CalendarEventFields
): boolean {
  return (
    current.title !== next.title ||
    current.startTime.getTime() !== next.startTime.getTime() ||
    current.endTime.getTime() !== next.endTime.getTime() ||
    current.meetingUrl !== next.meetingUrl ||
    current.htmlLink !== next.htmlLink
  )
}

/** Bots still trying to get in: told to leave when their event is removed. */
const _BOT_STATUSES_TO_LEAVE = new Set<BaasBotStatus | null>([
  'joining',
  'in_waiting_room'
])

function _getCalendarWebhookUrl(): string {
  return `${env.BASE_URL.replace(/\/$/, '')}/api/auth${CALENDAR_WEBHOOK_PATH}`
}

function _getGoogleCalendarClient(accessToken: string) {
  const auth = new google.auth.OAuth2()
  auth.setCredentials({ access_token: accessToken })
  return google.calendar({ version: 'v3', auth })
}

function hasCalendarScope(scope: string | null | undefined): boolean {
  if (!scope) {
    return false
  }

  return CALENDAR_SCOPE_MARKERS.some((marker) => scope.includes(marker))
}

async function setupCalendarWatch(userId: string) {
  // Skip setting up calendar watch if not using https
  if (!env.BASE_URL.startsWith('https://')) {
    throw new Error('Calendar watch can only be set up on https')
  }

  const accessToken = await getGoogleAccessTokenForUser(userId)
  const calendar = _getGoogleCalendarClient(accessToken)

  const existingCalendarWatch = await prisma.calendarWatch.findUnique({
    where: { userId }
  })

  if (existingCalendarWatch) {
    const isExpiringSoon =
      existingCalendarWatch.expiration.getTime() - Date.now() <
      CALENDAR_WATCH_RENEW_BEFORE_MS

    if (!isExpiringSoon) return

    try {
      await calendar.channels.stop({
        requestBody: {
          id: existingCalendarWatch.channelId,
          resourceId: existingCalendarWatch.resourceId
        }
      })
    } catch {
      // already expired/stopped, ignore
    }
  }

  const channelId = randomUUID()

  const { data } = await calendar.events.watch({
    calendarId: PRIMARY_CALENDAR_ID,
    requestBody: {
      id: channelId,
      type: 'web_hook',
      address: _getCalendarWebhookUrl(),
      token: randomUUID(),
      expiration: String(Date.now() + CALENDAR_WATCH_DURATION_MS)
    }
  })

  const validatedResponse = GoogleCalendarWatchResponseSchema.parse(data)

  await prisma.calendarWatch.upsert({
    where: { userId },
    create: {
      userId,
      channelId,
      resourceId: validatedResponse.resourceId,
      channelToken: randomUUID(),
      expiration: validatedResponse.expiration
    },
    update: {
      channelId,
      resourceId: validatedResponse.resourceId,
      expiration: validatedResponse.expiration
    }
  })
}

type SyncResult = { syncedCount: number }
// ! TODO-ARCHITECTURE: Move this state to DB or Redis if we change server architecture to multi machines
const syncChains = new Map<string, Promise<SyncResult>>()

async function _runCalendarSync(userId: string) {
  const accessToken = await getGoogleAccessTokenForUser(userId)
  const calendar = _getGoogleCalendarClient(accessToken)

  const syncWindowStart = DateTime.now()
  const syncWindowEnd = syncWindowStart.plus({
    days: CALENDAR_SYNC_WINDOW_DAYS
  })

  const events: calendar_v3.Schema$Event[] = []

  let pageToken: string | undefined

  do {
    const { data } = await calendar.events.list({
      calendarId: PRIMARY_CALENDAR_ID,
      singleEvents: true,
      showDeleted: true,
      pageToken,
      timeMin: syncWindowStart.toJSDate().toISOString(),
      timeMax: syncWindowEnd.toJSDate().toISOString()
    })

    if (data.items) events.push(...data.items)
    pageToken = data.nextPageToken ?? undefined
  } while (pageToken)

  const syncableEvents: { id: string; eventFields: CalendarEventFields }[] = []

  for (const event of events) {
    const validatedEvent = GoogleCalendarEventSchema.safeParse(event)
    if (!validatedEvent.success || validatedEvent.data.status === 'cancelled')
      continue

    const meetingUrl = extractMeetingUrlFromGoogleEvent(event)
    if (!meetingUrl) continue

    const { id, summary, start, end, htmlLink } = validatedEvent.data
    syncableEvents.push({
      id,
      eventFields: {
        title: summary?.trim() || 'Untitled event',
        startTime: start.dateTime,
        endTime: end.dateTime,
        meetingUrl,
        htmlLink: htmlLink ?? null
      }
    })
  }

  // One read for the whole sync, so unchanged events cost no query at all.
  const existingMeetings = await prisma.meeting.findMany({
    where: {
      userId,
      googleEventId: { in: syncableEvents.map((event) => event.id) }
    },
    select: {
      googleEventId: true,
      title: true,
      startTime: true,
      endTime: true,
      meetingUrl: true,
      htmlLink: true,
      deletedAt: true
    }
  })
  const existingByEventId = new Map(
    existingMeetings.map((meeting) => [meeting.googleEventId, meeting])
  )

  const validGoogleEventIds = new Set<string>()
  let syncedCount = 0

  for (const { id, eventFields } of syncableEvents) {
    const where = { googleEventId_userId: { googleEventId: id, userId } }
    const existing = existingByEventId.get(id)

    if (!existing) {
      await prisma.meeting.upsert({
        where,
        create: { userId, googleEventId: id, ...eventFields },
        update: { ...eventFields, deletedAt: null }
      })
    } else if (
      existing.deletedAt !== null ||
      _hasCalendarEventChanged(existing, eventFields)
    ) {
      // Unchanged meetings are not written, so a sync with no calendar
      // changes costs no writes.
      await prisma.meeting.update({
        where,
        // Also restores a meeting whose event was deleted and has come back
        data: { ...eventFields, deletedAt: null }
      })
    }

    validGoogleEventIds.add(id)
    syncedCount++
  }

  const existingMeetingsInWindow = await prisma.meeting.findMany({
    where: {
      deletedAt: null,
      userId,
      startTime: {
        gte: syncWindowStart.toJSDate(),
        lt: syncWindowEnd.toJSDate()
      }
    },
    select: {
      id: true,
      googleEventId: true,
      baasBotId: true,
      baasStatus: true,
      processingStatus: true,
      recordingStartedAt: true
    }
  })

  for (const meeting of existingMeetingsInWindow) {
    if (validGoogleEventIds.has(meeting.googleEventId)) continue

    // Keep meetings whose bot recorded or that are processing
    if (!canSoftDeleteMeeting(meeting)) continue

    // Soft delete keeps the row and its storage keys. The bot is told to
    // leave, so clear it and a restored event comes back dispatchable. The
    // write only applies if the meeting hasn't moved on since it was read.
    const deleted = await prisma.meeting.updateMany({
      where: {
        id: meeting.id,
        deletedAt: null,
        baasBotId: meeting.baasBotId,
        baasStatus: meeting.baasStatus,
        processingStatus: meeting.processingStatus,
        recordingStartedAt: null
      },
      data: {
        deletedAt: new Date(),
        baasBotId: null,
        baasStatus: null,
        baasStatusCode: null,
        baasStatusUpdatedAt: null
      }
    })

    if (
      deleted.count === 0 ||
      !meeting.baasBotId ||
      !_BOT_STATUSES_TO_LEAVE.has(meeting.baasStatus)
    ) {
      continue
    }

    const client = createMeetingBaasClient(env.MEETINGBAAS_API_KEY)
    const leaveResult = await client.leaveBot({
      bot_id: meeting.baasBotId
    })

    if (!leaveResult.success)
      console.error(
        `Bot failed to leave a deleted event ${meeting.id} ${JSON.stringify(leaveResult, null, 2)}`
      )
  }

  await prisma.calendarWatch
    .updateMany({
      where: { userId },
      data: { updatedAt: new Date() }
    })
    .catch(() => undefined)

  return { syncedCount }
}

async function syncCalendarEvents(userId: string) {
  const existingSyncRun = syncChains.get(userId)

  if (existingSyncRun) {
    // wait for it to complete before scheduling new run
    try {
      await existingSyncRun
    } catch {
      // ok let it be, will run new sync
    }
  }

  const thisRun = _runCalendarSync(userId)
  syncChains.set(userId, thisRun)

  try {
    const { syncedCount } = await thisRun
    return { syncedCount }
  } finally {
    if (syncChains.get(userId) === thisRun) syncChains.delete(userId)
  }
}

export { hasCalendarScope, setupCalendarWatch, syncCalendarEvents }
