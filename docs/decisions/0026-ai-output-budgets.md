# 0026. Every AI call has an output token budget, and prompts ask for short output

- **Status:** Accepted
- **Date:** 2026-12-08

## Context

No AI call set `maxOutputTokens`. Workers AI then applies its default of 256 tokens, which can cut the section notes JSON short, failing processing, or cut a plain-text summary short, which was saved as if complete. Both models reason before answering, and reasoning tokens count against the budget. On a 24-turn test meeting with the local model, reasoning was over 80% of each call's output: about 1,250 to 1,650 tokens for an answer of 200 to 500 tokens.

## Decision

- Each call has a budget in `AI_MAX_OUTPUT_TOKENS` (`packages/ai/src/model.ts`): transcript sections 8,192, section notes 16,384, summary 4,096, and assistant 4,096 per step. Each budget is several times the answer it allows, to leave room for reasoning.
- A call that stops at its budget (`finishReason: 'length'`) throws, so processing retries instead of storing a cut-off result.
- Prompts ask for as few tokens as possible: section summaries of at most 3 sentences (about 80 words), notes of at most 20 words, summaries of at most about 250 words with bullets of at most 15 words, JSON-only structured output, and short assistant replies. Brevity never drops a decision, action item or open question.
- The schema length caps stay where they were. The prompt targets sit well below them.

## Consequences

- Output length, and its cost, is bounded per call and tuned in one place.
- A meeting long enough to exceed a budget fails and retries, and then fails for good at the attempt limit, instead of saving a partial result. The budgets need raising if that shows up in traces.
- Asking for brief reasoning did not measurably shorten it on the local model. Only the answers got shorter.
