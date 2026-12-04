import '#src/env'
import { prisma, type Prisma, type ProcessingStatus } from '@repo/db'

import { MAX_PROCESSING_ATTEMPTS, RETRY_DELAYS_MS } from '#src/constants'
import { MEETING_PROCESSING_LEASE_MS } from '#src/process-pending-meetings/constants'

/** The statuses a worker run holds a meeting in while it retries. */
type RetryableProcessingStatus = Extract<
  ProcessingStatus,
  'importing' | 'processing'
>

type LockedMeetingAttemptRow = {
  id: string
  processingAttempts: number
}

type ClaimedMeeting = {
  id: string
  /** This run's attempt number, starting at 1. */
  attempts: number
}

type ClaimMeetingRowsOptions = {
  leaseMs: number
  status?: RetryableProcessingStatus
}

type ScheduleMeetingRetryParams = {
  meetingId: string
  status: RetryableProcessingStatus
  attempts: number
  error: string
}

async function extendMeetingProcessingLease(
  meetingId: string,
  leaseMs: number = MEETING_PROCESSING_LEASE_MS
): Promise<void> {
  await prisma.meeting.updateMany({
    where: {
      id: meetingId,
      processingStatus: { in: ['processing', 'importing'] }
    },
    data: { processingLeaseExpiresAt: new Date(Date.now() + leaseMs) }
  })
}

async function failMeetingProcessing(
  meetingId: string,
  reason: string
): Promise<void> {
  const result = await prisma.meeting.updateMany({
    where: {
      id: meetingId,
      processingStatus: { in: ['pending', 'processing', 'importing'] }
    },
    data: {
      processingStatus: 'failed',
      processingLeaseExpiresAt: null,
      processingError: reason
    }
  })

  if (result.count > 0) {
    console.error(`Meeting processing failed for ${meetingId}: ${reason}`)
  }
}

/**
 * Claims rows locked FOR UPDATE in `tx`: counts the attempt and takes the
 * lease. Rows that used up their attempts (e.g. runs that crashed) are
 * failed instead of claimed.
 */
async function claimMeetingRows(
  tx: Prisma.TransactionClient,
  rows: LockedMeetingAttemptRow[],
  { leaseMs, status }: ClaimMeetingRowsOptions
): Promise<ClaimedMeeting[]> {
  const exhaustedIds = rows
    .filter((row) => row.processingAttempts >= MAX_PROCESSING_ATTEMPTS)
    .map((row) => row.id)
  const claimable = rows.filter(
    (row) => row.processingAttempts < MAX_PROCESSING_ATTEMPTS
  )

  if (exhaustedIds.length > 0) {
    await tx.meeting.updateMany({
      where: { id: { in: exhaustedIds } },
      data: {
        processingStatus: 'failed',
        processingLeaseExpiresAt: null,
        processingError: `Gave up after ${MAX_PROCESSING_ATTEMPTS} attempts`
      }
    })
    console.error(
      `Gave up on ${exhaustedIds.length} meeting(s) after ${MAX_PROCESSING_ATTEMPTS} attempts: ${exhaustedIds.join(', ')}`
    )
  }

  if (claimable.length > 0) {
    await tx.meeting.updateMany({
      where: { id: { in: claimable.map((row) => row.id) } },
      data: {
        processingAttempts: { increment: 1 },
        processingLeaseExpiresAt: new Date(Date.now() + leaseMs),
        ...(status ? { processingStatus: status } : {})
      }
    })
  }

  return claimable.map((row) => ({
    id: row.id,
    attempts: row.processingAttempts + 1
  }))
}

/**
 * Records a temporary failure. The lease doubles as "not before", so the
 * meeting is claimed again after the backoff, or failed at the limit. A
 * meeting that already left `status` is left alone.
 */
async function scheduleMeetingRetry({
  meetingId,
  status,
  attempts,
  error
}: ScheduleMeetingRetryParams): Promise<void> {
  if (attempts >= MAX_PROCESSING_ATTEMPTS) {
    await failMeetingProcessing(meetingId, error)
    return
  }

  // attempts is 1–6 here: the limit was handled above.
  const delayMs = RETRY_DELAYS_MS[attempts - 1] ?? Math.max(...RETRY_DELAYS_MS)
  const scheduled = await prisma.meeting.updateMany({
    where: { id: meetingId, processingStatus: status },
    data: {
      processingLeaseExpiresAt: new Date(Date.now() + delayMs),
      processingError: error
    }
  })
  if (scheduled.count === 0) {
    return
  }
  console.warn(
    `Retrying ${meetingId} in ${Math.round(delayMs / 1000)}s (attempt ${attempts}): ${error}`
  )
}

export {
  claimMeetingRows,
  extendMeetingProcessingLease,
  failMeetingProcessing,
  scheduleMeetingRetry
}
export type { ClaimedMeeting, LockedMeetingAttemptRow }
