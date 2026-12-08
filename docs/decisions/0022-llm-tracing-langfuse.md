# 0022. AI calls are traced in Langfuse Cloud

- **Status:** Accepted
- **Date:** 2026-12-07

## Context

Processing makes up to four kinds of AI call per meeting, and the assistant runs a tool loop of up to 6 steps. The models are small (GLM-4.7-flash in prod), so a call can return output that fails our checks: sections that skip turns, or notes that cite turns outside their section. When a step failed, all we kept was one `processingError` string. The prompt, the model output, token usage and the assistant's tool results were lost. Each agent returned `tokenUsage`, but nothing read it.

## Decision

- **Langfuse Cloud**, through OpenTelemetry. `@repo/ai/telemetry` registers a `NodeTracerProvider` with Langfuse's span processor and `LangfuseVercelAiSdkIntegration` (AI SDK 7 `registerTelemetry`), so every AI SDK call is traced. Only `@repo/ai` depends on Langfuse. The apps call `startAiTelemetry` from `src/instrumentation.ts` right after env loads, and `shutdownAiTelemetry` on shutdown to export buffered spans.
- **Off without keys.** `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are optional, both or neither (`@repo/env` `langfuseEnvShape`). `LANGFUSE_BASE_URL` defaults to the EU cloud. Without keys, nothing is registered and AI calls run untraced. The environment is `NODE_ENV`.
- **Worker traces.** Each processing attempt is one trace, named `process-meeting` (a chain), and its user is the meeting's owner. All attempts of a meeting share the session `meeting:<meetingId>`, retries are tagged `retry`, and the trace metadata holds the meeting id and attempt. The section, embedding and summary steps are spans under it. A step that returns an error is level ERROR. The root's output is the outcome (`ready`, `retry`, `failed`, `stopped`) and the errors.
- **Assistant traces.** Each turn is one `ask-fathom` trace with the user's id (never their email). All turns of a conversation share the session `chat:<chat id>`. The web chat transport sends the chat id, and New chat starts a new chat, so a new session. The five tools are typed `retriever`.
- **Names.** Each AI call has a verb-first `functionId` (`split-transcript-sections`, `write-section-notes`, `write-meeting-summary`, `ask-fathom`). A span processor renames each call's root span from the AI SDK's `invoke_agent <model id>` to it.
- **Full inputs and outputs are recorded**, including transcripts and answers, because that is what a failed step is debugged from. Embedding vectors and embedded text are not recorded (the integration's default). Langfuse Cloud is a data processor for meeting content.
- **No sampling.** Volume is low. To sample, pass an OTel `TraceIdRatioBasedSampler` to the `NodeTracerProvider`. That samples whole traces.
- **Versions.** `@ai-sdk/otel@1.0.N` pins `ai@7.0.N` exactly, so a pnpm override keeps it on the patch of the locked `ai`. Bump both together. `@opentelemetry/api` is held at 1.9 for the OTel 2.x SDK that `@langfuse/otel` requires.

## Consequences

- A failed step shows its prompt, output, model, latency and tokens. The meeting's session shows every attempt in order.
- Token usage and latency can be filtered by step, user and environment. Costs need custom model prices for the Workers AI models (`@cf/zai-org/glm-4.7-flash`, `@cf/qwen/qwen3-embedding-0.6b`) in Langfuse's model settings, since Langfuse does not price them.
- Meeting transcripts and notes are stored in Langfuse Cloud and kept for its retention period. The privacy policy should name it. Setting `recordInputs` and `recordOutputs` to false on the calls removes the content.
- Spans still buffered when the process is killed without SIGTERM are lost.
- Bumping `ai` means bumping the `@ai-sdk/otel` override too, or a second `ai` is installed.
- The span renamer reads `gen_ai.agent.name`. If a future AI SDK stops setting it, root spans fall back to `invoke_agent <model id>`.
