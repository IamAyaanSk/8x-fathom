import { Prisma, prisma } from '@repo/db'

import { env } from '#src/env'
import { getErrorMessage } from '#src/error'
import {
  MEETING_PROCESSING_LEASE_MS,
  PENDING_PROCESSING_BATCH_SIZE,
  PENDING_PROCESSING_TRANSACTION_TIMEOUT_MS
} from '#src/process-pending-meetings/constants'
import { processMeeting } from '#src/process-pending-meetings/process-meeting'
import {
  claimMeetingRows,
  scheduleMeetingRetry,
  type LockedMeetingAttemptRow
} from '#src/utils'

/**
 * Pending meetings, and processing ones whose lease expired: a crashed run,
 * or a retry whose backoff (stored as the lease) has passed.
 */
async function _lockPendingMeetingRows(
  tx: Prisma.TransactionClient,
  limit: number
): Promise<LockedMeetingAttemptRow[]> {
  const demoUserFilter = env.DEMO_USER_EMAIL
    ? Prisma.sql`
        AND NOT EXISTS (
          SELECT 1
          FROM "user" u
          WHERE u.id = m."userId"
            AND LOWER(u.email) = LOWER(${env.DEMO_USER_EMAIL})
        )
      `
    : Prisma.empty

  return tx.$queryRaw<LockedMeetingAttemptRow[]>`
    SELECT m.id, m."processingAttempts" AS "processingAttempts"
    FROM meeting m
    WHERE m."processingStatus" IN (
        'pending'::"ProcessingStatus",
        'processing'::"ProcessingStatus"
      )
      AND (
        m."processingLeaseExpiresAt" IS NULL
        OR m."processingLeaseExpiresAt" < NOW()
      )
      AND m."deletedAt" IS NULL
      ${demoUserFilter}
    ORDER BY m."updatedAt" ASC
    LIMIT ${limit}
    FOR UPDATE OF m SKIP LOCKED
  `
}

export async function processPendingMeetings() {
  try {
    const claims = await prisma.$transaction(
      async (tx) => {
        const rows = await _lockPendingMeetingRows(
          tx,
          PENDING_PROCESSING_BATCH_SIZE
        )
        return claimMeetingRows(tx, rows, {
          leaseMs: MEETING_PROCESSING_LEASE_MS,
          status: 'processing'
        })
      },
      { timeout: PENDING_PROCESSING_TRANSACTION_TIMEOUT_MS }
    )

    if (claims.length === 0) {
      return
    }

    console.log(
      `Pending processing: picked ${claims.length} meeting${claims.length === 1 ? '' : 's'}`
    )

    await Promise.all(
      claims.map(async (claim) => {
        try {
          await processMeeting(claim.id, claim.attempts)
        } catch (error) {
          console.error(
            `Unexpected meeting processing error for ${claim.id}: `,
            error
          )
          await scheduleMeetingRetry({
            meetingId: claim.id,
            status: 'processing',
            attempts: claim.attempts,
            error: getErrorMessage(error)
          })
        }
      })
    )
  } catch (error) {
    console.error('Pending processing tick failed', error)
  }
}
