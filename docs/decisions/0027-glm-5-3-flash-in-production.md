# 0027. GLM-5.3 Flash is the production LLM

- **Status:** Accepted
- **Date:** 2026-12-09

## Context

Production used `@cf/zai-org/glm-4.7-flash` on Workers AI ([0007](0007-ai-providers.md)). The model is small, so its structured output fails our checks: sections that skip turns, and notes that cite turns outside their section ([0022](0022-llm-tracing-langfuse.md), [known issues](../known-issues.md)). A failed check retries the whole step, which repeats its billed calls. The replacement must stay cheap per meeting, run on Workers AI, and support tool calling and structured output.

## Decision

- Production LLM: `@cf/zai-org/glm-5.3-flash`, in `packages/ai/src/model.ts`. It costs $0.15 per million input tokens and $0.50 per million output tokens, against $0.06 and $0.40 for GLM-4.7 Flash.
- Everything else in [0007](0007-ai-providers.md) stands: Workers AI in prod, LM Studio in dev, and `@cf/qwen/qwen3-embedding-0.6b` for embeddings.
- GLM-5.3 Flash is the newer version of the same model family, so the prompts and the JSON-fence middleware stay as they are.

## Consequences

- An hour-long meeting costs about $0.02 at the full output budgets, roughly 40K input and 28K output tokens.
- The output budgets ([0026](0026-ai-output-budgets.md)) were sized against the local model and are not yet checked against this one.
- Langfuse prices Workers AI models only from custom prices, so add one for `@cf/zai-org/glm-5.3-flash`.
- The model may require the Workers Paid plan. On the free plan its requests fail with 403.
- Stronger options on Workers AI, if notes quality is still weak: `@cf/openai/gpt-oss-120b` ($0.35 / $0.75).
