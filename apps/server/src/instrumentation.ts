import { startAiTelemetry } from '@repo/ai/telemetry'
import { getLangfuseCredentials } from '@repo/env'

import { env } from '#src/env'

// Imported by the entry point right after env, before the app serves requests.
startAiTelemetry({
  environment: env.NODE_ENV,
  langfuse: getLangfuseCredentials(env)
})
