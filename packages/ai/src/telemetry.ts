import { LangfuseSpanProcessor } from '@langfuse/otel'
import { LangfuseOtelSpanAttributes } from '@langfuse/tracing'
import { LangfuseVercelAiSdkIntegration } from '@langfuse/vercel-ai-sdk'
import { trace } from '@opentelemetry/api'
import {
  NodeTracerProvider,
  type Span,
  type SpanProcessor
} from '@opentelemetry/sdk-trace-node'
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

/** Where the AI SDK puts a call's `telemetry.functionId` on its root span. */
const _FUNCTION_ID_ATTRIBUTE = 'gen_ai.agent.name'

/**
 * Names each AI SDK call's root span by its `functionId`
 * (`write-section-notes`), instead of the SDK's `invoke_agent <model id>`,
 * which reads the same for every call. The model stays on the span.
 */
class _FunctionIdSpanNamer implements SpanProcessor {
  onStart(span: Span): void {
    const functionId = span.attributes[_FUNCTION_ID_ATTRIBUTE]
    if (typeof functionId === 'string' && functionId.length > 0) {
      span.updateName(functionId)
    }
  }

  onEnd(): void {}

  forceFlush(): Promise<void> {
    return Promise.resolve()
  }

  shutdown(): Promise<void> {
    return Promise.resolve()
  }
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
    spanProcessors: [
      new _FunctionIdSpanNamer(),
      new LangfuseSpanProcessor({ ...langfuse, environment })
    ]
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

/**
 * Files the running AI SDK tool call as a Langfuse retriever instead of a
 * generic tool. Call from the `execute` of a tool that only looks data up:
 * the SDK runs it inside the tool's span.
 */
function markActiveToolCallAsRetriever() {
  trace
    .getActiveSpan()
    ?.setAttribute(LangfuseOtelSpanAttributes.OBSERVATION_TYPE, 'retriever')
}

export { startAiTelemetry, shutdownAiTelemetry, markActiveToolCallAsRetriever }
export type { AiTelemetryOptions, LangfuseCredentials }
