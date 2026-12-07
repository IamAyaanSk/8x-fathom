import { LangfuseSpanProcessor } from '@langfuse/otel'
import {
  LangfuseOtelSpanAttributes,
  propagateAttributes,
  startActiveObservation,
  type LangfuseSpanAttributes
} from '@langfuse/tracing'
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

type MeetingProcessingTraceContext = {
  meetingId: string
  /** The meeting's owner. */
  userId: string
  /** This run's attempt number, from 1. */
  attempt: number
}

type MeetingProcessingResult = {
  /**
   * `ready`: the meeting is done. `retry`: it is scheduled to run again.
   * `failed`: it hit the attempt limit. `stopped`: a step, or another run,
   * already ended processing.
   */
  outcome: 'ready' | 'retry' | 'failed' | 'stopped'
  errors: string[]
}

/** Marks an observation as failed when there are errors. */
function _errorAttributes(
  errors: string[]
): Pick<LangfuseSpanAttributes, 'level' | 'statusMessage'> {
  if (errors.length === 0) {
    return {}
  }
  return { level: 'ERROR', statusMessage: errors.join('; ') }
}

/**
 * Traces one processing attempt of a meeting. Each attempt is one trace,
 * and every attempt of the same meeting shares a session, so retries read
 * in order. The steps and AI calls inside `run` nest under it.
 */
function traceMeetingProcessing(
  { meetingId, userId, attempt }: MeetingProcessingTraceContext,
  run: () => Promise<MeetingProcessingResult>
): Promise<MeetingProcessingResult> {
  return propagateAttributes(
    {
      traceName: 'process-meeting',
      sessionId: `meeting:${meetingId}`,
      userId,
      metadata: { meetingId, attempt: String(attempt) },
      tags: attempt > 1 ? ['retry'] : []
    },
    () =>
      startActiveObservation(
        'process-meeting',
        async (observation) => {
          observation.update({ input: { meetingId, attempt } })
          const result = await run()
          observation.update({
            output: result,
            ..._errorAttributes(result.errors)
          })
          return result
        },
        { asType: 'chain' }
      )
  )
}

/**
 * Traces one step of a processing attempt. `run` returns the step's error
 * message, or null; an error marks the step as failed.
 */
function traceMeetingProcessingStep(
  name: string,
  run: () => Promise<string | null>
): Promise<string | null> {
  return startActiveObservation(name, async (observation) => {
    const error = await run()
    if (error) {
      observation.update(_errorAttributes([error]))
    }
    return error
  })
}

type AssistantTurnTraceContext = {
  userId: string
  /** The chat the turn belongs to: one id per conversation. */
  chatId: string
}

/**
 * Files the AI calls inside `run` as one Ask Fathom turn: a trace named
 * `ask-fathom`, in the session `chat:<chatId>` with every other turn of the
 * conversation. Spans created later in the stream keep these attributes.
 */
function traceAssistantTurn<T>(
  { userId, chatId }: AssistantTurnTraceContext,
  run: () => Promise<T>
): Promise<T> {
  return propagateAttributes(
    { traceName: 'ask-fathom', sessionId: `chat:${chatId}`, userId },
    run
  )
}

export {
  startAiTelemetry,
  shutdownAiTelemetry,
  markActiveToolCallAsRetriever,
  traceMeetingProcessing,
  traceMeetingProcessingStep,
  traceAssistantTurn
}
export type {
  AiTelemetryOptions,
  AssistantTurnTraceContext,
  LangfuseCredentials,
  MeetingProcessingResult,
  MeetingProcessingTraceContext
}
