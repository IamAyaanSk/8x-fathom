import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import {
  extractJsonMiddleware,
  wrapLanguageModel,
  type EmbeddingModel,
  type FinishReason,
  type LanguageModel
} from 'ai'
import { createWorkersAI } from 'workers-ai-provider'

/**
 * Hard limit for one AI request. It keeps a processing run well inside its
 * 45 min lease, so a hung call fails and retries instead of a second run
 * starting the same (billed) calls alongside it.
 */
const _AI_REQUEST_TIMEOUT_MS = 10 * 60_000

/** fetch with the time limit, keeping any signal the caller passed. */
const _fetchWithTimeout: typeof globalThis.fetch = (input, init) => {
  const timeout = AbortSignal.timeout(_AI_REQUEST_TIMEOUT_MS)
  return fetch(input, {
    ...init,
    signal: init?.signal ? AbortSignal.any([init.signal, timeout]) : timeout
  })
}

// Use the Workers AI REST API directly. The AI Gateway response shape does not
// match what workers-ai-provider expects (embeddings miss `result`; chat misses
// OpenAI-style `choices`), which surfaces as "Cannot read properties of
// undefined (reading 'choices')".
const cloudflareAI = createWorkersAI({
  apiKey: `${process.env.CLOUDFLARE_API_TOKEN}`,
  accountId: `${process.env.CLOUDFLARE_ACCOUNT_ID}`,
  fetch: _fetchWithTimeout
})

const lmstudio = createOpenAICompatible({
  name: 'lmstudio',
  baseURL: process.env.LM_STUDIO_BASE_URL!,
  apiKey: process.env.LM_STUDIO_API_KEY!,
  // Send `json_schema` for structured output: LM Studio rejects `json_object`.
  supportsStructuredOutputs: true,
  fetch: _fetchWithTimeout
})

const _baseLlmModel =
  process.env.NODE_ENV === 'production'
    ? cloudflareAI('@cf/zai-org/glm-5.3-flash')
    : lmstudio('nvidia/nemotron-3-nano-4b')

export const llmModel: LanguageModel = _baseLlmModel

/**
 * For structured output. Strips the markdown fences a model may wrap its
 * JSON in, which would otherwise fail parsing.
 */
export const llmJsonModel: LanguageModel = wrapLanguageModel({
  model: _baseLlmModel,
  middleware: extractJsonMiddleware()
})

export const embeddingModel: EmbeddingModel =
  process.env.NODE_ENV === 'production'
    ? cloudflareAI.textEmbeddingModel('@cf/qwen/qwen3-embedding-0.6b')
    : lmstudio.embeddingModel('text-embedding-qwen3-embedding-0.6b')

/**
 * Most tokens each AI call may write. Workers AI defaults to 256, which cuts
 * structured output short (ADR 0026). The models reason before answering and
 * reasoning counts here: on a 24-turn meeting it was over 80% of the output,
 * so each budget is several times the answer it allows. The assistant's
 * budget is per step.
 */
export const AI_MAX_OUTPUT_TOKENS = {
  transcriptSections: 8192,
  sectionNotes: 16_384,
  meetingSummary: 4096,
  meetingAssistant: 4096
} as const

/**
 * Throws when a call stopped at its output token budget, so a cut-off result
 * is retried instead of stored. `what` names the output, e.g. `Section notes`.
 */
export function assertOutputWithinBudget(
  finishReason: FinishReason,
  what: string
): void {
  if (finishReason === 'length') {
    throw new Error(`${what} hit the output token limit`)
  }
}
