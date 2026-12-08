import { z } from 'zod/v4'

const _langfuseKeySchema = z.string().trim().min(1).optional()

/**
 * Langfuse tracing env, spread into an app's env schema. Set both keys or
 * neither: without them tracing is off.
 */
const langfuseEnvShape = {
  LANGFUSE_PUBLIC_KEY: _langfuseKeySchema,
  LANGFUSE_SECRET_KEY: _langfuseKeySchema,
  /** EU cloud by default. US region: https://us.cloud.langfuse.com */
  LANGFUSE_BASE_URL: z.url().default('https://cloud.langfuse.com')
}

type LangfuseEnv = z.infer<z.ZodObject<typeof langfuseEnvShape>>

/**
 * Flags a Langfuse key set without the other. Call from the app env
 * schema's `superRefine`.
 */
function refineLangfuseEnv(env: LangfuseEnv, ctx: z.RefinementCtx) {
  if (env.LANGFUSE_PUBLIC_KEY && !env.LANGFUSE_SECRET_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['LANGFUSE_SECRET_KEY'],
      message: 'Required when LANGFUSE_PUBLIC_KEY is set'
    })
  }
  if (env.LANGFUSE_SECRET_KEY && !env.LANGFUSE_PUBLIC_KEY) {
    ctx.addIssue({
      code: 'custom',
      path: ['LANGFUSE_PUBLIC_KEY'],
      message: 'Required when LANGFUSE_SECRET_KEY is set'
    })
  }
}

/** The Langfuse credentials, or null when tracing is off. */
function getLangfuseCredentials(env: LangfuseEnv) {
  if (!env.LANGFUSE_PUBLIC_KEY || !env.LANGFUSE_SECRET_KEY) {
    return null
  }
  return {
    publicKey: env.LANGFUSE_PUBLIC_KEY,
    secretKey: env.LANGFUSE_SECRET_KEY,
    baseUrl: env.LANGFUSE_BASE_URL
  }
}

export { langfuseEnvShape, refineLangfuseEnv, getLangfuseCredentials }
export type { LangfuseEnv }
