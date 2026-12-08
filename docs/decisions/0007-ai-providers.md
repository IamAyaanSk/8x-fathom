# 0007. Cloudflare Workers AI in prod, LM Studio in dev

- **Status:** Accepted; the production LLM is superseded by [0027](0027-glm-5-3-flash-in-production.md)
- **Date:** 2026-09-16

## Context

Summaries, action items, embeddings and RAG chat need an LLM and an embedding model, cheaply. Local development should not cost money.

## Decision

- Vercel AI SDK, with the provider chosen by `NODE_ENV` in `packages/ai/src/model.ts`:
  - prod: Workers AI (`@cf/zai-org/glm-4.7-flash`, `@cf/qwen/qwen3-embedding-0.6b`)
  - dev: LM Studio over the OpenAI-compatible API
- Embeddings are 1024-dimensional, stored in `TranscriptChunk.embedding` (pgvector) and queried with `<=>`.

## Consequences

- Changing the embedding model means a migration and a re-embed of every transcript.
- No vector index yet. This is fine at current volume.
