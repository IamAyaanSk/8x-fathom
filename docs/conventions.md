# Conventions

Strict unless a task explicitly overrides them. Some existing code predates these rules: follow the rules, not the drift.

## TypeScript

- No `any`. Use `unknown` + narrowing, generics, `z.infer`, Prisma types.
- Avoid `as`. If one is unavoidable, add a one-line comment saying why.
- `import type` for type-only imports. Zod from `zod/v4`.
- Named exports via a bottom `export { … }`. No default exports.
- Module-private helpers are `_prefixed`. Constants are `UPPER_SNAKE`. Files are `kebab-case`.
- Internal imports go through `package.json` `imports` aliases (`#src/*`, `#components/*`, `#lib/*`, `#hooks/*`), not relative paths.

## Logic

- Early returns, linear flow. No nested ternaries.
- Derive, don't store. Server data lives in TanStack Query / route loaders, not `useState` + `useEffect`.
- One source of truth: shared fields in `shared-validations`, API shapes in `api-contract`, DB shapes from Prisma. Never redefine a schema or type.
- Code goes in the package that owns the concern ([architecture](architecture.md#packages)). Ask before blurring a boundary.

## Adding an endpoint

1. Reusable fields → `packages/shared-validations`.
2. Contract → `packages/api-contract/src/v1/…` (`meeting/<sub-resource>.ts` for meeting APIs). Wrap the payload with `_createResponseApiZod` → `{ message, success, data? }`. Naming: `<verb><Resource>ResponseSchema` / `<Verb><Resource>Response` (also `RequestParams`, `RequestBody`).
3. Server → controller in `apps/server/src/v1/controllers/<feature>/` typed `Response<…>`, errors via `next(error)`. Route in `src/v1/routes/`. Prisma only in controllers/services.
4. Client → `packages/api-client/src/v1/<resource>/index.ts` (`_getApiClient()` + `schema.parse`) and `hooks.ts` (`xxxQueryKeys`, `xxxQueryOptions`, `useXxxQuery`, `useXxxMutation`).
5. Web → prefetch in the route `loader` with `queryClient.ensureQueryData`, then read with hooks in components.
6. Demo user: block mutations on the server ([ADR 0006](decisions/0006-demo-account.md)).
7. Run `pnpm check-types` and `pnpm lint`.

## Web

- Route files export only `Route`. Page components live in `src/components/pages/`, feature components in `src/components/<feature>/`.
- UI primitives come from `@repo/ui-web/components/*`.
- Colors: semantic tokens from `packages/ui-web/src/styles/globals.css` only (`bg-background`, `text-muted-foreground`, …). No palette or arbitrary colors. Add a token if one is missing.
- React Compiler is on, so don't hand-memoize new code.
- Never edit `routeTree.gen.ts`.

## Server & worker

- Better Auth mounts before `express.json()`.
- Validate env in `src/env.ts` with `unsafeValidateEnv`. Declare new vars in `turbo.json`.
- Worker tasks claim rows with `FOR UPDATE SKIP LOCKED`, stay idempotent, and exclude the demo user.

## Database

- Schema and migrations live in `packages/database`. Commands: `pnpm --filter @repo/db db:migrate | db:generate | db:studio`.
- pgvector columns are `Unsupported("vector")`. Read and write them with `$queryRaw` / `$executeRaw`.

## Tooling

- Format: oxfmt (no semicolons, single quotes, no trailing commas, sorted imports and Tailwind classes). Run `pnpm format:fix`.
- Lint: `pnpm lint` / `pnpm lint:fix`.
- Dependencies: use `catalog:` when the package is cataloged in `pnpm-workspace.yaml`.
- Never commit or read `.env*` files (except `.env.example`).
