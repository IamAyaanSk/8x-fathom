import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import pg from 'pg'
import type { PoolClient, QueryResultRow } from 'pg'

const { Pool } = pg

// ============================================================================
// Types & Interfaces
// ============================================================================

export type ReplicationMode = 'truncate' | 'upsert'

export interface ScriptOptions {
  sourceDbUrl: string
  targetDbUrl: string
  mode: ReplicationMode
  clean: boolean
  batchSize: number
  tables: string[] | null
  excludeTables: string[]
  userFilter: string | null
  dryRun: boolean
  yes: boolean
  verbose: boolean
}

export interface ColumnMetadata {
  name: string
  dataType: string
  udtName: string
  isNullable: boolean
}

export interface TableMetadata {
  name: string
  columns: ColumnMetadata[]
  primaryKeys: string[]
  hasVector: boolean
  hasJson: boolean
}

export interface TableReplicationResult {
  tableName: string
  sourceRows: number
  replicatedRows: number
  targetRowsTotal: number
  durationMs: number
  status: 'ok' | 'skipped' | 'failed'
  error?: string
}

interface WhereClause {
  text: string
  params: unknown[]
}

// Canonical topological ordering respecting foreign key relationships
// Parents must come before children for inserts; reverse for truncate/delete.
export const CANONICAL_TABLE_ORDER: readonly string[] = [
  'user',
  'verification',
  'session',
  'account',
  'calendar_watch',
  'meeting',
  'meeting_participant',
  'meeting_chat_message',
  'highlight',
  'scratchpad_entry',
  'action_item',
  'transcript_chunk',
  'transcript_turn',
  'meeting_section',
  'meeting_decision',
  'meeting_open_question'
]

// ============================================================================
// Environment & CLI Helpers
// ============================================================================

function tryLoadEnv(filePath: string): void {
  try {
    if (existsSync(filePath)) {
      process.loadEnvFile(filePath)
    }
  } catch {
    // Ignore load errors for optional files
  }
}

function loadAvailableEnvFiles(): void {
  const currentDir = dirname(fileURLToPath(import.meta.url))
  const candidatePaths = [
    resolve(currentDir, '.env'),
    resolve(currentDir, '..', '.env'),
    resolve(currentDir, '..', 'apps', 'server', '.env'),
    resolve(currentDir, '..', 'packages', 'database', '.env'),
    resolve(currentDir, '..', 'apps', 'worker', '.env')
  ]

  for (const candidate of candidatePaths) {
    tryLoadEnv(candidate)
  }
}

export function maskDbUrl(urlStr: string): string {
  try {
    const parsed = new URL(urlStr)
    if (parsed.password) {
      parsed.password = '••••••••'
    }
    return parsed.toString()
  } catch {
    return urlStr.replace(/:([^:@/]+)@/, ':••••••••@')
  }
}

export function parseCliArgs(
  argv: string[] = process.argv.slice(2)
): ScriptOptions {
  loadAvailableEnvFiles()

  const options: ScriptOptions = {
    sourceDbUrl:
      process.env.SOURCE_DATABASE_URL || process.env.DATABASE_URL || '',
    targetDbUrl: process.env.TARGET_DATABASE_URL || '',
    mode: 'truncate',
    clean: true,
    batchSize: 500,
    tables: null,
    excludeTables: [],
    userFilter: null,
    dryRun: false,
    yes: false,
    verbose: false
  }

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (!arg) continue

    if (arg === '--help' || arg === '-h') {
      printHelpAndExit()
    } else if (arg === '--source-db') {
      const next = argv[++i]
      if (next) options.sourceDbUrl = next
    } else if (arg === '--target-db') {
      const next = argv[++i]
      if (next) options.targetDbUrl = next
    } else if (arg === '--mode') {
      const next = argv[++i]
      if (next === 'truncate' || next === 'upsert') {
        options.mode = next
      } else {
        console.error(
          `Invalid mode "${next}". Expected "truncate" or "upsert".`
        )
        process.exit(1)
      }
    } else if (arg === '--clean') {
      const next = argv[i + 1]
      if (next === 'true' || next === 'false') {
        options.clean = next === 'true'
        i++
      } else {
        options.clean = true
      }
    } else if (arg === '--no-clean') {
      options.clean = false
    } else if (arg === '--batch-size') {
      const next = argv[++i]
      const parsedSize = Number.parseInt(next || '', 10)
      if (Number.isFinite(parsedSize) && parsedSize > 0) {
        options.batchSize = parsedSize
      }
    } else if (arg === '--tables') {
      const next = argv[++i]
      if (next) {
        options.tables = next
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      }
    } else if (arg === '--exclude') {
      const next = argv[++i]
      if (next) {
        options.excludeTables = next
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      }
    } else if (arg === '--user') {
      const next = argv[++i]
      if (next) options.userFilter = next.trim()
    } else if (arg === '--dry-run') {
      options.dryRun = true
    } else if (arg === '-y' || arg === '--yes') {
      options.yes = true
    } else if (arg === '-v' || arg === '--verbose') {
      options.verbose = true
    }
  }

  return options
}

function printHelpAndExit(): never {
  console.log(`
8x Fathom — Database Replication Tool

Replicates Postgres data from a source database to a target database with:
  • Foreign-key topological dependency ordering
  • Auto-detection of schema, columns, and pgvector embeddings
  • Safe batch chunking respecting Postgres 65,535 parameter limits
  • Optional user-scoped filtering (--user <id|email>)
  • Atomic transaction protection & dry-run planning

Usage:
  tsx scripts/replicate-db.ts [options]
  node --experimental-strip-types scripts/replicate-db.ts [options]

Connection Options:
  --source-db <url>         Source Postgres connection string
                            (default: SOURCE_DATABASE_URL or DATABASE_URL)
  --target-db <url>         Target Postgres connection string
                            (default: TARGET_DATABASE_URL)

Replication Behavior:
  --mode <truncate|upsert>  Replication strategy:
                              truncate: Clean target tables then bulk insert (default)
                              upsert: Insert with ON CONFLICT DO UPDATE on primary keys
  --clean <true|false>      Truncate/delete target rows prior to inserting (default: true)
  --no-clean                Shorthand for --clean false
  --batch-size <number>     Rows per insert batch chunk (default: 500, auto-adjusted)

Filtering:
  --tables <t1,t2,...>      Comma-separated list of tables to replicate (default: all)
  --exclude <t1,t2,...>     Comma-separated list of tables to skip
  --user <id|email>         Scope replication to a specific user and all their cascaded data
                            (meetings, highlights, notes, action items, vectors)

Safety & Utilities:
  --dry-run                 Inspect databases, count rows, and print plan without writing
  -y, --yes                 Skip confirmation prompts
  -v, --verbose             Enable detailed debug query logging
  -h, --help                Show this help message

Examples:
  # Replicate entire database to local Postgres (with dry run first)
  pnpm replicate-db --source-db "$PROD_DB" --target-db "$LOCAL_DB" --dry-run
  pnpm replicate-db --source-db "$PROD_DB" --target-db "$LOCAL_DB" -y

  # Replicate only one user's meetings and vector chunks to target DB
  pnpm replicate-db --source-db "$PROD_DB" --target-db "$LOCAL_DB" --user "user@domain.com"

  # Sync updates without wiping existing target records
  pnpm replicate-db --source-db "$PROD_DB" --target-db "$LOCAL_DB" --mode upsert
`)
  process.exit(0)
}

// ============================================================================
// Database Introspection & Schema Helpers
// ============================================================================

function createDbPool(connectionString: string): pg.Pool {
  const isSsl =
    connectionString.includes('sslmode=require') ||
    connectionString.includes('neon.tech') ||
    connectionString.includes('supabase') ||
    connectionString.includes('aws.rds')

  return new Pool({
    connectionString,
    ssl: isSsl ? { rejectUnauthorized: false } : undefined,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 15000
  })
}

async function fetchPublicTables(client: PoolClient): Promise<string[]> {
  const result = await client.query<{ table_name: string }>(`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    ORDER BY table_name ASC
  `)
  return result.rows.map((r) => r.table_name)
}

async function fetchTableMetadata(
  client: PoolClient,
  tableName: string
): Promise<TableMetadata | null> {
  const colsRes = await client.query<{
    column_name: string
    data_type: string
    udt_name: string
    is_nullable: string
  }>(
    `
    SELECT column_name, data_type, udt_name, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = $1
    ORDER BY ordinal_position ASC
  `,
    [tableName]
  )

  if (colsRes.rows.length === 0) {
    return null
  }

  const pkRes = await client.query<{ column_name: string }>(
    `
    SELECT kcu.column_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    WHERE tc.constraint_type = 'PRIMARY KEY'
      AND tc.table_schema = 'public'
      AND tc.table_name = $1
    ORDER BY kcu.ordinal_position ASC
  `,
    [tableName]
  )

  const columns: ColumnMetadata[] = colsRes.rows.map((row) => ({
    name: row.column_name,
    dataType: row.data_type,
    udtName: row.udt_name,
    isNullable: row.is_nullable === 'YES'
  }))

  const primaryKeys = pkRes.rows.map((r) => r.column_name)
  const hasVector = columns.some((c) => c.udtName === 'vector')
  const hasJson = columns.some(
    (c) => c.udtName === 'json' || c.udtName === 'jsonb'
  )

  return {
    name: tableName,
    columns,
    primaryKeys,
    hasVector,
    hasJson
  }
}

async function ensureTargetVectorExtension(
  client: PoolClient
): Promise<boolean> {
  try {
    await client.query('CREATE EXTENSION IF NOT EXISTS vector;')
    return true
  } catch (error) {
    console.warn(
      `  ⚠ Warning: Unable to auto-create "vector" extension on target: ${
        error instanceof Error ? error.message : String(error)
      }`
    )
    return false
  }
}

// ============================================================================
// Query Builders & Filter Helpers
// ============================================================================

function buildTableWhereClause(
  tableName: string,
  userFilterId: string | null
): WhereClause {
  if (!userFilterId) {
    return { text: '', params: [] }
  }

  switch (tableName) {
    case 'user':
      return { text: 'WHERE "id" = $1', params: [userFilterId] }
    case 'session':
    case 'account':
    case 'calendar_watch':
    case 'meeting':
      return { text: 'WHERE "userId" = $1', params: [userFilterId] }
    case 'meeting_participant':
    case 'meeting_chat_message':
    case 'highlight':
    case 'scratchpad_entry':
    case 'action_item':
    case 'transcript_chunk':
    case 'transcript_turn':
    case 'meeting_section':
    case 'meeting_decision':
    case 'meeting_open_question':
      return {
        text: 'WHERE "meetingId" IN (SELECT "id" FROM "meeting" WHERE "userId" = $1)',
        params: [userFilterId]
      }
    case 'verification':
      // Verification tokens are not tied to a user ID. Skip for user-scoped runs.
      return { text: 'WHERE 1 = 0', params: [] }
    default:
      return { text: '', params: [] }
  }
}

function computeEffectiveBatchSize(
  columnCount: number,
  requestedBatchSize: number
): number {
  const safeCols = Math.max(1, columnCount)
  // Max Postgres query params = 65,535. Cap total params per insert statement at 30,000 for safety.
  const maxSafeRows = Math.max(1, Math.floor(30000 / safeCols))
  return Math.min(requestedBatchSize, maxSafeRows)
}

function buildBatchInsertSql(
  tableName: string,
  columns: ColumnMetadata[],
  primaryKeys: string[],
  rowCount: number,
  mode: ReplicationMode
): { sql: string; buildParams: (rows: QueryResultRow[]) => unknown[] } {
  const colNamesList = columns.map((c) => `"${c.name}"`).join(', ')
  const valueRows: string[] = []

  let paramIndex = 1
  for (let r = 0; r < rowCount; r++) {
    const rowPlaceholders: string[] = []
    for (const col of columns) {
      if (col.udtName === 'vector') {
        rowPlaceholders.push(`$${paramIndex}::vector`)
      } else if (col.udtName === 'json' || col.udtName === 'jsonb') {
        rowPlaceholders.push(`$${paramIndex}::jsonb`)
      } else {
        rowPlaceholders.push(`$${paramIndex}`)
      }
      paramIndex++
    }
    valueRows.push(`(${rowPlaceholders.join(', ')})`)
  }

  let conflictClause = ''
  if (mode === 'upsert' && primaryKeys.length > 0) {
    const nonPkCols = columns.filter((c) => !primaryKeys.includes(c.name))
    if (nonPkCols.length > 0) {
      const updates = nonPkCols.map((c) => {
        if (c.udtName === 'vector') {
          return `"${c.name}" = EXCLUDED."${c.name}"::vector`
        }
        if (c.udtName === 'json' || c.udtName === 'jsonb') {
          return `"${c.name}" = EXCLUDED."${c.name}"::jsonb`
        }
        return `"${c.name}" = EXCLUDED."${c.name}"`
      })
      conflictClause = ` ON CONFLICT (${primaryKeys.map((k) => `"${k}"`).join(', ')}) DO UPDATE SET ${updates.join(', ')}`
    } else {
      conflictClause = ` ON CONFLICT (${primaryKeys.map((k) => `"${k}"`).join(', ')}) DO NOTHING`
    }
  }

  const sql = `INSERT INTO "${tableName}" (${colNamesList}) VALUES ${valueRows.join(', ')}${conflictClause}`

  const buildParams = (rows: QueryResultRow[]): unknown[] => {
    const params: unknown[] = []
    for (const row of rows) {
      for (const col of columns) {
        const val = row[col.name]
        if (val === undefined || val === null) {
          params.push(null)
        } else if (
          (col.udtName === 'json' || col.udtName === 'jsonb') &&
          typeof val === 'object'
        ) {
          params.push(JSON.stringify(val))
        } else {
          params.push(val)
        }
      }
    }
    return params
  }

  return { sql, buildParams }
}

// ============================================================================
// Main Replication Logic
// ============================================================================

export async function runReplication(options: ScriptOptions): Promise<void> {
  const startTime = Date.now()

  // 1. Validation & Safety Checks
  if (!options.sourceDbUrl) {
    console.error(
      '❌ Error: Source database URL is required.\n   Pass --source-db <url> or set SOURCE_DATABASE_URL or DATABASE_URL.'
    )
    process.exit(1)
  }

  if (!options.targetDbUrl) {
    console.error(
      '❌ Error: Target database URL is required.\n   Pass --target-db <url> or set TARGET_DATABASE_URL.'
    )
    process.exit(1)
  }

  if (options.sourceDbUrl.trim() === options.targetDbUrl.trim()) {
    console.error(
      '❌ Fatal: Source and target database URLs are IDENTICAL.\n   Aborting replication to prevent self-truncation or data corruption.'
    )
    process.exit(1)
  }

  console.log('\n============================================================')
  console.log('             8x FATHOM DATABASE REPLICATOR                 ')
  console.log('============================================================')
  console.log(`📡 Source DB:    ${maskDbUrl(options.sourceDbUrl)}`)
  console.log(`🎯 Target DB:    ${maskDbUrl(options.targetDbUrl)}`)
  console.log(`⚙  Mode:         ${options.mode}`)
  console.log(`🧹 Clean Target: ${options.clean}`)
  console.log(`📦 Batch Size:   ${options.batchSize}`)
  if (options.userFilter) {
    console.log(`👤 User Filter:  ${options.userFilter}`)
  }
  if (options.dryRun) {
    console.log(
      `🔍 Execution:    DRY RUN (no changes will be applied to target)`
    )
  }
  console.log('------------------------------------------------------------\n')

  const sourcePool = createDbPool(options.sourceDbUrl)
  const targetPool = createDbPool(options.targetDbUrl)

  const sourceClient = await sourcePool.connect()
  const targetClient = await targetPool.connect()

  try {
    // 2. Health & Ping Check
    process.stdout.write('Connecting to source database... ')
    const sourceVerRes = await sourceClient.query<{ version: string }>(
      'SELECT version()'
    )
    console.log('✓ Connected')
    if (options.verbose) {
      console.log(`  Source: ${sourceVerRes.rows[0]?.version}`)
    }

    process.stdout.write('Connecting to target database... ')
    const targetVerRes = await targetClient.query<{ version: string }>(
      'SELECT version()'
    )
    console.log('✓ Connected')
    if (options.verbose) {
      console.log(`  Target: ${targetVerRes.rows[0]?.version}`)
    }

    // 3. Pre-flight pgvector extension
    process.stdout.write('Checking pgvector extension on target... ')
    const hasVectorExt = await ensureTargetVectorExtension(targetClient)
    if (hasVectorExt) {
      console.log('✓ Active')
    }

    // 4. Resolve User Filter if requested
    let resolvedUserId: string | null = null
    if (options.userFilter) {
      const isEmail = options.userFilter.includes('@')
      const userRes = await sourceClient.query<{
        id: string
        email: string
        name: string
      }>(
        `SELECT id, email, name FROM "user" WHERE ${isEmail ? 'email = $1' : 'id = $1'} LIMIT 1`,
        [options.userFilter]
      )

      if (userRes.rows.length === 0) {
        console.error(
          `\n❌ Error: User "${options.userFilter}" was not found in source database.`
        )
        process.exit(1)
      }

      const foundUser = userRes.rows[0]
      if (foundUser) {
        resolvedUserId = foundUser.id
        console.log(
          `✓ Filter resolved: ${foundUser.name} (${foundUser.email}) [ID: ${foundUser.id}]`
        )
      }
    }

    // 5. Discover & Filter Tables in Topological Order
    const sourceTables = await fetchPublicTables(sourceClient)
    const targetTables = await fetchPublicTables(targetClient)

    if (options.verbose) {
      console.log(`Source tables: ${sourceTables.join(', ')}`)
      console.log(`Target tables: ${targetTables.join(', ')}`)
    }

    // Determine tables to replicate:
    // Follow CANONICAL_TABLE_ORDER first, then append any remaining common tables
    const commonTablesSet = new Set(
      sourceTables.filter((t) => targetTables.includes(t))
    )

    let candidateTables: string[] = []
    for (const canonical of CANONICAL_TABLE_ORDER) {
      if (commonTablesSet.has(canonical)) {
        candidateTables.push(canonical)
      }
    }

    // Append any extra non-canonical tables found in both DBs (except internal prisma migrations)
    for (const t of commonTablesSet) {
      if (!candidateTables.includes(t) && t !== '_prisma_migrations') {
        candidateTables.push(t)
      }
    }

    // Apply --tables and --exclude options
    if (options.tables && options.tables.length > 0) {
      const allowedSet = new Set(options.tables)
      candidateTables = candidateTables.filter((t) => allowedSet.has(t))
    }

    if (options.excludeTables.length > 0) {
      const excludedSet = new Set(options.excludeTables)
      candidateTables = candidateTables.filter((t) => !excludedSet.has(t))
    }

    if (candidateTables.length === 0) {
      console.log('ℹ No matching tables found for replication.')
      return
    }

    console.log(
      `\nFound ${candidateTables.length} tables to replicate in order:`
    )
    console.log(`  ${candidateTables.join(' ➔ ')}\n`)

    // 6. Introspect Schema for Each Table
    const tableMetadataList: TableMetadata[] = []
    for (const tableName of candidateTables) {
      const sourceMeta = await fetchTableMetadata(sourceClient, tableName)
      const targetMeta = await fetchTableMetadata(targetClient, tableName)

      if (!sourceMeta || !targetMeta) {
        console.warn(
          `  ⚠ Skipping "${tableName}": metadata missing in source or target.`
        )
        continue
      }

      // Intersect columns: only replicate columns present in both source and target
      const targetColMap = new Map(targetMeta.columns.map((c) => [c.name, c]))
      const matchingColumns: ColumnMetadata[] = []

      for (const sCol of sourceMeta.columns) {
        const tCol = targetColMap.get(sCol.name)
        if (tCol) {
          matchingColumns.push(sCol)
        } else if (options.verbose) {
          console.warn(
            `    Column "${sCol.name}" in table "${tableName}" does not exist in target. Omitted.`
          )
        }
      }

      if (matchingColumns.length === 0) {
        console.warn(`  ⚠ Table "${tableName}" has no common columns. Skipped.`)
        continue
      }

      tableMetadataList.push({
        name: tableName,
        columns: matchingColumns,
        primaryKeys: targetMeta.primaryKeys,
        hasVector: matchingColumns.some((c) => c.udtName === 'vector'),
        hasJson: matchingColumns.some(
          (c) => c.udtName === 'json' || c.udtName === 'jsonb'
        )
      })
    }

    // 7. Dry-Run Planning & Source Counting
    console.log('Calculating table row counts & replication plan...')
    const tablePlan: {
      meta: TableMetadata
      where: WhereClause
      sourceRowCount: number
      targetRowCount: number
    }[] = []

    for (const meta of tableMetadataList) {
      const where = buildTableWhereClause(meta.name, resolvedUserId)
      const countRes = await sourceClient.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "${meta.name}" ${where.text}`,
        where.params
      )
      const sourceCount = Number.parseInt(countRes.rows[0]?.count || '0', 10)

      const targetCountRes = await targetClient.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM "${meta.name}"`
      )
      const targetCount = Number.parseInt(
        targetCountRes.rows[0]?.count || '0',
        10
      )

      tablePlan.push({
        meta,
        where,
        sourceRowCount: sourceCount,
        targetRowCount: targetCount
      })
    }

    // Print Plan Summary
    console.log(
      '\n┌────────────────────────────┬─────────────┬─────────────┬────────┐'
    )
    console.log(
      '│ Table                      │ Source Rows │ Target Rows │ Vector │'
    )
    console.log(
      '├────────────────────────────┼─────────────┼─────────────┼────────┤'
    )
    for (const item of tablePlan) {
      const name = item.meta.name.padEnd(26)
      const src = item.sourceRowCount.toLocaleString().padStart(11)
      const tgt = item.targetRowCount.toLocaleString().padStart(11)
      const vec = (item.meta.hasVector ? '✓ yes' : '-').padEnd(6)
      console.log(`│ ${name} │ ${src} │ ${tgt} │ ${vec} │`)
    }
    console.log(
      '└────────────────────────────┴─────────────┴─────────────┴────────┘\n'
    )

    if (options.dryRun) {
      console.log(
        '✅ DRY RUN complete. No changes were committed to target database.'
      )
      return
    }

    // 8. Safety check for production targets
    const targetIsLikelyProd =
      options.targetDbUrl.includes('prod') ||
      (options.targetDbUrl.includes('neon.tech') &&
        !options.targetDbUrl.includes('dev') &&
        !options.targetDbUrl.includes('stage'))

    if (targetIsLikelyProd && !options.yes) {
      console.warn(
        '⚠️  WARNING: Target database appears to be a remote/production instance!'
      )
      console.warn(
        '   To proceed, re-run with --yes or -y to confirm overwriting target data.'
      )
      process.exit(1)
    }

    // 9. Begin Execution
    console.log('Starting replication execution...')
    const results: TableReplicationResult[] = []

    // Snapshot reading on source for transaction consistency
    await sourceClient.query(
      'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;'
    )

    // Wrap target modifications in transaction
    await targetClient.query('BEGIN;')

    try {
      // Step A: Clean target tables if requested
      if (options.clean && options.mode === 'truncate') {
        if (resolvedUserId) {
          console.log(
            `🧹 Cleaning prior records for user ${options.userFilter} on target...`
          )
          // Deleting user on target cascades to sessions, accounts, meetings, and meeting children
          await targetClient.query('DELETE FROM "user" WHERE "id" = $1', [
            resolvedUserId
          ])
          console.log('✓ Cleaned user-scoped target records.')
        } else {
          console.log(
            '🧹 Truncating target tables in reverse dependency order...'
          )
          // Reverse order: children first, or TRUNCATE ... CASCADE
          const reverseTables = [...tableMetadataList]
            .reverse()
            .map((t) => `"${t.name}"`)
            .join(', ')

          await targetClient.query(`TRUNCATE TABLE ${reverseTables} CASCADE;`)
          console.log('✓ Target tables truncated successfully.')
        }
      }

      // Step B: Replicate Each Table in Topological Order
      for (let idx = 0; idx < tablePlan.length; idx++) {
        const item = tablePlan[idx]
        if (!item) continue

        const { meta, where, sourceRowCount } = item
        const tableStart = Date.now()
        const tableIndexStr = `[${idx + 1}/${tablePlan.length}]`

        if (sourceRowCount === 0) {
          console.log(`  ${tableIndexStr} ${meta.name} ➔ 0 rows (skipped)`)
          results.push({
            tableName: meta.name,
            sourceRows: 0,
            replicatedRows: 0,
            targetRowsTotal: item.targetRowCount,
            durationMs: Date.now() - tableStart,
            status: 'skipped'
          })
          continue
        }

        const effectiveBatchSize = computeEffectiveBatchSize(
          meta.columns.length,
          options.batchSize
        )

        // Prepare select column expressions
        const selectCols = meta.columns
          .map((col) => {
            if (col.udtName === 'vector') {
              return `"${col.name}"::text AS "${col.name}"`
            }
            return `"${col.name}"`
          })
          .join(', ')

        const orderClause =
          meta.primaryKeys.length > 0
            ? meta.primaryKeys.map((k) => `"${k}" ASC`).join(', ')
            : `"${meta.columns[0]?.name ?? 'ctid'}" ASC`

        const selectQuery = `
          SELECT ${selectCols}
          FROM "${meta.name}"
          ${where.text}
          ORDER BY ${orderClause}
          LIMIT $${where.params.length + 1} OFFSET $${where.params.length + 2}
        `

        let rowsCopied = 0
        const totalBatches = Math.ceil(sourceRowCount / effectiveBatchSize)

        for (let batchNum = 0; batchNum < totalBatches; batchNum++) {
          const offset = batchNum * effectiveBatchSize
          const batchRes = await sourceClient.query<QueryResultRow>(
            selectQuery,
            [...where.params, effectiveBatchSize, offset]
          )

          if (batchRes.rows.length === 0) break

          const { sql: insertSql, buildParams } = buildBatchInsertSql(
            meta.name,
            meta.columns,
            meta.primaryKeys,
            batchRes.rows.length,
            options.mode
          )

          const insertParams = buildParams(batchRes.rows)
          await targetClient.query(insertSql, insertParams)

          rowsCopied += batchRes.rows.length

          if (totalBatches > 1 && (batchNum + 1) % 5 === 0) {
            process.stdout.write(
              `\r  ${tableIndexStr} ${meta.name} ➔ batch ${batchNum + 1}/${totalBatches} (${rowsCopied}/${sourceRowCount} rows)`
            )
          }
        }

        const duration = Date.now() - tableStart
        console.log(
          `  ${tableIndexStr} ${meta.name} ➔ ${rowsCopied.toLocaleString()} rows copied in ${duration}ms`
        )

        // Query new target total
        const finalCountRes = await targetClient.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM "${meta.name}"`
        )
        const finalTargetTotal = Number.parseInt(
          finalCountRes.rows[0]?.count || '0',
          10
        )

        results.push({
          tableName: meta.name,
          sourceRows: sourceRowCount,
          replicatedRows: rowsCopied,
          targetRowsTotal: finalTargetTotal,
          durationMs: duration,
          status: 'ok'
        })
      }

      // Step C: Commit Transactions
      await targetClient.query('COMMIT;')
      await sourceClient.query('COMMIT;')
      console.log('\n✓ Transaction successfully committed to target database.')
    } catch (err) {
      await targetClient.query('ROLLBACK;').catch(() => undefined)
      await sourceClient.query('ROLLBACK;').catch(() => undefined)
      throw err
    }

    // 10. Final Summary Report
    const totalTimeMs = Date.now() - startTime
    const totalRowsReplicated = results.reduce(
      (sum, r) => sum + r.replicatedRows,
      0
    )

    console.log(
      '\n============================================================'
    )
    console.log('                 REPLICATION SUMMARY                        ')
    console.log('============================================================')
    console.log(
      '┌────────────────────────────┬─────────────┬─────────────┬─────────────┬──────────┐'
    )
    console.log(
      '│ Table                      │ Source Rows │ Replicated  │ Target Post │ Duration │'
    )
    console.log(
      '├────────────────────────────┼─────────────┼─────────────┼─────────────┼──────────┤'
    )

    for (const r of results) {
      const name = r.tableName.padEnd(26)
      const src = r.sourceRows.toLocaleString().padStart(11)
      const rep = r.replicatedRows.toLocaleString().padStart(11)
      const post = r.targetRowsTotal.toLocaleString().padStart(11)
      const dur = `${r.durationMs}ms`.padStart(8)
      console.log(`│ ${name} │ ${src} │ ${rep} │ ${post} │ ${dur} │`)
    }

    console.log(
      '└────────────────────────────┴─────────────┴─────────────┴─────────────┴──────────┘'
    )
    console.log(`\n🎉 Replication completed successfully!`)
    console.log(
      `   Total Rows Replicated: ${totalRowsReplicated.toLocaleString()}`
    )
    console.log(
      `   Total Time Elapsed:    ${(totalTimeMs / 1000).toFixed(2)}s\n`
    )
  } catch (error) {
    console.error('\n❌ Fatal error during database replication:', error)
    process.exit(1)
  } finally {
    sourceClient.release()
    targetClient.release()
    await sourcePool.end().catch(() => undefined)
    await targetPool.end().catch(() => undefined)
  }
}

// Direct CLI entrypoint check
const currentFile = fileURLToPath(import.meta.url)
if (process.argv[1] && resolve(process.argv[1]) === resolve(currentFile)) {
  const cliOptions = parseCliArgs()
  void runReplication(cliOptions)
}
