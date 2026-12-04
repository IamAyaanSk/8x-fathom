/**
 * Wait before the next import or processing attempt after attempt N failed
 * (N = 1…6). Together they give up after about 3h45m.
 */
const RETRY_DELAYS_MS = [
  30_000,
  2 * 60_000,
  10 * 60_000,
  30 * 60_000,
  60 * 60_000,
  2 * 60 * 60_000
] as const

/** Attempts before an import or processing run is failed for good. */
const MAX_PROCESSING_ATTEMPTS = RETRY_DELAYS_MS.length + 1

export { MAX_PROCESSING_ATTEMPTS, RETRY_DELAYS_MS }
