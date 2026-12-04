export const RECONCILE_BOT_STATUS_BATCH_SIZE = 25
export const RECONCILE_BOT_STATUS_CRON_EXPRESSION = '*/10 * * * *'
/** Skip bots whose status changed this recently: their webhooks are still arriving. */
export const RECONCILE_QUIET_MS = 10 * 60_000
/** A polled failure code must be this old before it is final (retrying may follow). */
export const RECONCILE_FAILURE_SETTLE_MS = 10 * 60_000
/** Live bots of meetings that ended this long ago are closed as stale. */
export const BOT_STALE_AFTER_END_MS = 24 * 60 * 60_000
