/** Every 30s, so processing starts soon after an import finishes. */
export const PENDING_PROCESSING_CRON_EXPRESSION = '*/30 * * * * *'
export const PENDING_PROCESSING_BATCH_SIZE = 3
export const PENDING_PROCESSING_TRANSACTION_TIMEOUT_MS = 120_000
export const MEETING_PROCESSING_LEASE_MS = 45 * 60 * 1000
export const TRANSCRIPT_CHUNK_MAX_CHARS = 2800
/** A transcript with fewer words fails processing as too short. */
export const MIN_TRANSCRIPT_WORD_COUNT = 50
