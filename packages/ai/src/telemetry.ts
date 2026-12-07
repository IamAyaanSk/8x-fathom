import { LangfuseSpanProcessor } from '@langfuse/otel'
import { LangfuseVercelAiSdkIntegration } from '@langfuse/vercel-ai-sdk'
import { NodeTracerProvider } from '@opentelemetry/sdk-trace-node'
import { registerTelemetry } from 'ai'

type LangfuseCredentials = {
  publicKey: string
  secretKey: string
  baseUrl: string
}

type AiTelemetryOptions = {
  /** Langfuse environment the traces are filed under, e.g. `production`. */
  environment: string
  /** Null leaves tracing off: AI calls still run, untraced. */
  langfuse: LangfuseCredentials | null
}

let _tracerProvider: NodeTracerProvider | null = null

/**
 * Sends every AI SDK call to Langfuse. Call once at startup, after env is
 * loaded and before the first AI call. Only LLM spans are exported (the
 * Langfuse processor drops HTTP and DB spans by default).
 */
function startAiTelemetry({ environment, langfuse }: AiTelemetryOptions) {
  if (_tracerProvider) {
    return
  }

  if (!langfuse) {
    console.info('Langfuse tracing is off: LANGFUSE_* keys are not set')
    return
  }

  _tracerProvider = new NodeTracerProvider({
    spanProcessors: [new LangfuseSpanProcessor({ ...langfuse, environment })]
  })
  // Registers the AsyncLocalStorage context manager too, which carries the
  // active trace and its attributes across awaits.
  _tracerProvider.register()
  registerTelemetry(new LangfuseVercelAiSdkIntegration())
}

/** Exports buffered spans, then stops tracing. Call on shutdown. */
async function shutdownAiTelemetry(): Promise<void> {
  const provider = _tracerProvider
  _tracerProvider = null
  await provider?.shutdown()
}

export { startAiTelemetry, shutdownAiTelemetry }
export type { AiTelemetryOptions, LangfuseCredentials }
