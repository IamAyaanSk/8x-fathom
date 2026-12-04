import { Prisma, prisma } from '@repo/db'
import {
  createMeetingBaasClient,
  getBotArtifacts
} from '@repo/meeting-dispatch'
import { R2UploadError } from '@repo/r2'
import { baasSignedArtifactUrlsSchema } from '@repo/shared-validations/meeting'

import { env } from '#src/env'
import {
  ARTIFACT_IMPORT_BATCH_SIZE,
  ARTIFACT_IMPORT_FETCH_TIMEOUT_MS,
  ARTIFACT_IMPORT_LEASE_MS,
  ARTIFACT_IMPORT_TRANSACTION_TIMEOUT_MS
} from '#src/import-meeting-artifacts/constants'
import {
  meetingChatMessagesR2Key,
  meetingRecordingR2Key,
  meetingTranscriptR2Key
} from '#src/import-meeting-artifacts/constants'
import { putR2ObjectFromUrl } from '#src/r2-storage'
import {
  claimMeetingRows,
  extendMeetingProcessingLease,
  failMeetingProcessing,
  scheduleMeetingRetry,
  type ClaimedMeeting,
  type LockedMeetingAttemptRow
} from '#src/utils'

const _ARTIFACTS_GONE_REASON =
  'Artifacts are no longer available at MeetingBaas'

/** Signed URL statuses that mean the URL expired or the file is gone. */
const _EXPIRED_URL_STATUS_CODES = new Set([403, 404])

async function _lockImportingMeetingRows(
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
    WHERE m."processingStatus" = 'importing'::"ProcessingStatus"
      AND m."deletedAt" IS NULL
      ${demoUserFilter}
      AND (
        m."processingLeaseExpiresAt" IS NULL
        OR m."processingLeaseExpiresAt" < NOW()
      )
    ORDER BY m."updatedAt" ASC
    LIMIT ${limit}
    FOR UPDATE OF m SKIP LOCKED
  `
}

function _errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Unknown error'
}

/**
 * Signed URLs expire 4 hours after they were issued. Fetches fresh ones so
 * the next tick can retry, or fails the import if the artifacts are gone.
 */
async function _refreshSignedUrls(
  { id: meetingId, attempts }: ClaimedMeeting,
  botId: string | null,
  error: string
): Promise<void> {
  if (!botId) {
    await failMeetingProcessing(meetingId, _ARTIFACTS_GONE_REASON)
    return
  }

  const client = createMeetingBaasClient(env.MEETINGBAAS_API_KEY)
  const result = await getBotArtifacts(client, botId)

  if (!result.success) {
    await scheduleMeetingRetry({
      meetingId,
      status: 'importing',
      attempts,
      error: `${error}; refreshing signed URLs failed: ${result.message}`
    })
    return
  }

  const { artifacts, artifactsDeleted } = result.data
  if (
    artifactsDeleted ||
    !(artifacts.transcription ?? artifacts.rawTranscription)
  ) {
    await failMeetingProcessing(meetingId, _ARTIFACTS_GONE_REASON)
    return
  }

  await prisma.meeting.updateMany({
    where: { id: meetingId, processingStatus: 'importing' },
    data: {
      baasSignedArtifactUrls: artifacts,
      processingLeaseExpiresAt: null,
      processingError: error
    }
  })
  console.warn(`Refreshed signed artifact URLs for ${meetingId}`)
}

async function _handleImportError(
  claim: ClaimedMeeting,
  botId: string | null,
  error: unknown
): Promise<void> {
  const message = _errorMessage(error)

  if (error instanceof R2UploadError) {
    if (_EXPIRED_URL_STATUS_CODES.has(error.statusCode)) {
      await _refreshSignedUrls(claim, botId, message)
      return
    }
    if (
      error.statusCode >= 400 &&
      error.statusCode < 500 &&
      error.statusCode !== 408 &&
      error.statusCode !== 429
    ) {
      await failMeetingProcessing(claim.id, message)
      return
    }
  }

  await scheduleMeetingRetry({
    meetingId: claim.id,
    status: 'importing',
    attempts: claim.attempts,
    error: message
  })
}

async function _importMeeting(claim: ClaimedMeeting): Promise<void> {
  const meetingId = claim.id
  const meeting = await prisma.meeting.findUnique({
    where: { id: meetingId, processingStatus: 'importing' },
    select: {
      id: true,
      baasBotId: true,
      baasSignedArtifactUrls: true,
      recordingR2Key: true,
      transcriptR2Key: true,
      chatMessagesR2Key: true
    }
  })

  if (!meeting) {
    return
  }

  try {
    const parsedUrls = baasSignedArtifactUrlsSchema.safeParse(
      meeting.baasSignedArtifactUrls
    )

    if (!parsedUrls.success) {
      await failMeetingProcessing(meetingId, 'Invalid signed artifact URLs')
      return
    }

    const urls = parsedUrls.data
    const transcriptionUrl = urls.transcription ?? urls.rawTranscription

    if (!transcriptionUrl) {
      await failMeetingProcessing(meetingId, 'Missing transcription signed URL')
      return
    }

    let recordingR2Key = meeting.recordingR2Key
    let transcriptR2Key = meeting.transcriptR2Key
    let chatMessagesR2Key = meeting.chatMessagesR2Key

    if (urls.video && !recordingR2Key) {
      await extendMeetingProcessingLease(meetingId, ARTIFACT_IMPORT_LEASE_MS)

      const key = meetingRecordingR2Key(meeting.id)
      await putR2ObjectFromUrl(
        key,
        urls.video,
        ARTIFACT_IMPORT_FETCH_TIMEOUT_MS
      )
      recordingR2Key = key

      // The video is the expensive download: save its key right away so a
      // retry after a later failure doesn't fetch it again.
      await prisma.meeting.updateMany({
        where: { id: meetingId, processingStatus: 'importing' },
        data: { recordingR2Key }
      })
    }

    if (!transcriptR2Key) {
      await extendMeetingProcessingLease(meetingId, ARTIFACT_IMPORT_LEASE_MS)

      const key = meetingTranscriptR2Key(meeting.id)
      await putR2ObjectFromUrl(
        key,
        transcriptionUrl,
        ARTIFACT_IMPORT_FETCH_TIMEOUT_MS
      )
      transcriptR2Key = key
    }

    // Chat is best-effort: it must not fail the import.
    try {
      if (urls.chatMessages && !chatMessagesR2Key) {
        await extendMeetingProcessingLease(meetingId, ARTIFACT_IMPORT_LEASE_MS)

        const key = meetingChatMessagesR2Key(meeting.id)
        await putR2ObjectFromUrl(
          key,
          urls.chatMessages,
          ARTIFACT_IMPORT_FETCH_TIMEOUT_MS
        )
        chatMessagesR2Key = key
      }
    } catch (error) {
      console.error(
        `Artifact chat messages import failed for ${meetingId}:`,
        error
      )
    }

    await prisma.meeting.updateMany({
      where: { id: meetingId, processingStatus: 'importing' },
      data: {
        recordingR2Key,
        transcriptR2Key,
        chatMessagesR2Key,
        baasSignedArtifactUrls: Prisma.DbNull,
        artifactsImportedAt: new Date(),
        processingStatus: 'pending',
        processingLeaseExpiresAt: null,
        processingAttempts: 0,
        processingError: null
      }
    })
  } catch (error) {
    console.error(`Artifact import failed for ${meetingId}:`, error)
    await _handleImportError(claim, meeting.baasBotId, error)
  }
}

export async function importMeetingArtifacts() {
  try {
    const claims = await prisma.$transaction(
      async (tx) => {
        const rows = await _lockImportingMeetingRows(
          tx,
          ARTIFACT_IMPORT_BATCH_SIZE
        )
        return claimMeetingRows(tx, rows, {
          leaseMs: ARTIFACT_IMPORT_LEASE_MS
        })
      },
      { timeout: ARTIFACT_IMPORT_TRANSACTION_TIMEOUT_MS }
    )

    if (claims.length === 0) {
      return
    }

    console.log(
      `Artifact import: picked ${claims.length} meeting${claims.length === 1 ? '' : 's'}`
    )

    await Promise.all(
      claims.map(async (claim) => {
        try {
          await _importMeeting(claim)
        } catch (error) {
          console.error(`Artifact import failed for ${claim.id}:`, error)
        }
      })
    )
  } catch (error) {
    console.error('Artifact import tick failed', error)
  }
}
