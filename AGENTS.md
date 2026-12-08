# AGENTS.md

8x Fathom: an AI meeting notetaker. Calendar-driven bots record meetings; the app serves playback, AI summaries, action items and a Q&A assistant over the notes and transcripts. pnpm + Turborepo monorepo: `apps/{web,server,worker}`, shared `packages/*`.

## Read on demand

| Need                                       | Doc                                          |
| ------------------------------------------ | -------------------------------------------- |
| System, stack, packages, meeting lifecycle | [docs/architecture.md](docs/architecture.md) |
| Code rules, adding an endpoint             | [docs/conventions.md](docs/conventions.md)   |
| Why things are the way they are            | [docs/decisions/](docs/decisions/README.md)  |
| Known weak spots to revisit if they break  | [docs/known-issues.md](docs/known-issues.md) |
| Setup and env                              | [README.md](README.md)                       |

## Commands

```sh
pnpm dev                 # web + server
pnpm --filter worker dev # worker
pnpm check-types && pnpm lint && pnpm format
pnpm --filter @repo/db db:migrate
```

## Hard rules

- No `any`. No casts used to dodge modeling. No duplicated schemas or types ([conventions](docs/conventions.md)).
- Respect package boundaries. API shapes live only in `api-contract`. Web goes through `api-client`.
- Theme tokens only, no palette colors. Never edit `routeTree.gen.ts`.
- Never read or commit `.env*` files.
- Below ~90% sure about requirements, ownership or a breaking change: ask first.
- Record each significant architectural or scope decision as an ADR in `docs/decisions/`.
- Read and follow `docs/conventions.md` strictly before writing code.
