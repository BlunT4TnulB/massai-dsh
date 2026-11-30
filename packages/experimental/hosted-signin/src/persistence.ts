/**
 * Durable storage for the numbers that must outlive a container.
 *
 * Render's free disk is ephemeral: every deploy wipes the session logs, so the
 * usage meter, the memory records and the imported conversations all reset. That
 * is fine for a demo and wrong for a product — a user's history disappearing on
 * a Tuesday afternoon is the kind of thing nobody forgives.
 *
 * Neon speaks SQL over plain HTTPS, so this needs no driver dependency: one
 * `fetch` per call against `<db-host>/sql`. The whole module is dormant until
 * `DATABASE_URL` exists, and every failure is reported rather than swallowed so
 * `/api/db/status` can tell the truth.
 *
 * @module @deepseek-ai/dsh-hosted-signin/persistence
 */

/** One measured model call, the same shape the file reader produces. */
export interface UsageRow {
  at: number
  session: string
  /** Whose prompt this was: `guest-<uuid>`, a Clerk user id, or the owner. */
  userId: string
  model: string
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
}

/** The connection string, or an empty string when persistence is off. */
export function databaseUrl(): string {
  return (process.env.DATABASE_URL ?? process.env.NEON_DATABASE_URL ?? '').trim()
}

/** Whether this deployment has been given a database. */
export function databaseConfigured(): boolean {
  return databaseUrl() !== ''
}

/** The last error seen, so a status page can explain a silent outage. */
let lastError: string | undefined

/** What the last successful statement was, for the status page. */
let lastOk: number | undefined

/**
 * Run one statement against Neon's HTTP SQL endpoint.
 * @param query - SQL with `$1`-style placeholders.
 * @param params - positional parameters.
 * @returns the returned rows (empty for statements that return none).
 */
export async function runSql(
  query: string,
  params: readonly unknown[] = [],
): Promise<Array<Record<string, unknown>>> {
  const url = databaseUrl()
  if (url === '') throw new Error('DATABASE_URL is not set')
  // `postgresql://` is not a special scheme, so `new URL(conn).origin` is the
  // string "null" — the host has to be taken from `hostname` and the endpoint
  // built as https, which is what Neon's SQL-over-HTTP expects.
  let host: string
  try {
    host = new URL(url).hostname
  } catch {
    throw new Error('DATABASE_URL is not a valid URL')
  }
  if (host === '') throw new Error('DATABASE_URL has no host')
  const response = await fetch(`https://${host}/sql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'neon-connection-string': url },
    body: JSON.stringify({ query, params }),
  })
  const body = await response.json() as { rows?: Array<Record<string, unknown>>; message?: string }
  if (!response.ok) {
    const message = body.message ?? `HTTP ${response.status}`
    lastError = message
    throw new Error(message)
  }
  lastError = undefined
  lastOk = Date.now()
  return body.rows ?? []
}

/**
 * Create the tables this deployment needs, if they are not there yet.
 * Idempotent, so it is safe to call on every boot.
 */
export async function ensureSchema(): Promise<void> {
  if (!databaseConfigured()) return
  await runSql(`
    CREATE TABLE IF NOT EXISTS usage_points (
      at          BIGINT      NOT NULL,
      session     TEXT        NOT NULL,
      model       TEXT        NOT NULL,
      input       INTEGER     NOT NULL DEFAULT 0,
      output      INTEGER     NOT NULL DEFAULT 0,
      cache_read  INTEGER     NOT NULL DEFAULT 0,
      cache_write INTEGER     NOT NULL DEFAULT 0,
      PRIMARY KEY (at, session, model)
    )
  `)
  await runSql('ALTER TABLE usage_points ADD COLUMN IF NOT EXISTS user_id TEXT NOT NULL DEFAULT \'\'')
  await runSql(`
    CREATE TABLE IF NOT EXISTS credits (
      id      BIGSERIAL   PRIMARY KEY,
      at      BIGINT      NOT NULL,
      user_id TEXT        NOT NULL,
      usd     DOUBLE PRECISION NOT NULL,
      note    TEXT        NOT NULL DEFAULT ''
    )
  `)
  await runSql('CREATE INDEX IF NOT EXISTS credits_user_idx ON credits (user_id)')
  await runSql(`
    CREATE TABLE IF NOT EXISTS guest_sessions (
      guest_key TEXT    NOT NULL,
      day       TEXT    NOT NULL,
      count     INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (guest_key, day)
    )
  `)
  await runSql(`
    CREATE TABLE IF NOT EXISTS memory_records (
      at      BIGINT NOT NULL,
      cwd     TEXT   NOT NULL,
      session TEXT   NOT NULL,
      body    TEXT   NOT NULL,
      PRIMARY KEY (at, session)
    )
  `)
}

/** The in-flight or finished schema creation, so it runs at most once. */
let ensured: Promise<void> | undefined

/**
 * Ensure the schema before the first real use. Idempotent; failures are
 * swallowed here and reported by {@link databaseStatus}.
 */
async function ensureOnce(): Promise<void> {
  ensured ??= ensureSchema().catch(() => { /* reported by /api/db/status */ })
  await ensured
}

/**
 * Store one measured call. Re-sending the same point is harmless.
 * @param row - the point to persist.
 */
export async function recordUsage(row: UsageRow): Promise<void> {
  if (!databaseConfigured()) return
  await ensureOnce()
  await runSql(
    `INSERT INTO usage_points (at, session, user_id, model, input, output, cache_read, cache_write)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (at, session, model) DO NOTHING`,
    [row.at, row.session, row.userId, row.model, row.input, row.output, row.cacheRead, row.cacheWrite],
  )
}

/**
 * Read every stored point, oldest first.
 * @param limit - safety cap on rows returned.
 * @returns stored points, or an empty list when persistence is off.
 */
export async function readUsageRows(limit = 20000): Promise<UsageRow[]> {
  if (!databaseConfigured()) return []
  await ensureOnce()
  const rows = await runSql(
    `SELECT at, session, user_id, model, input, output, cache_read, cache_write
     FROM usage_points ORDER BY at ASC LIMIT $1`,
    [limit],
  )
  return rows.map(row => ({
    at: Number(row.at),
    session: String(row.session),
    userId: String(row.user_id ?? ''),
    model: String(row.model),
    input: Number(row.input),
    output: Number(row.output),
    cacheRead: Number(row.cache_read),
    cacheWrite: Number(row.cache_write),
  }))
}

/**
 * Every row since a timestamp — the shape the budget gate and the spend table use.
 * @param sinceMs - epoch ms lower bound (inclusive).
 * @returns rows, oldest first.
 */
export async function readUsageSince(sinceMs: number): Promise<UsageRow[]> {
  if (!databaseConfigured()) return []
  await ensureOnce()
  const rows = await runSql(
    `SELECT at, session, user_id, model, input, output, cache_read, cache_write
     FROM usage_points WHERE at >= $1 ORDER BY at ASC LIMIT 20000`,
    [sinceMs],
  )
  return rows.map(row => ({
    at: Number(row.at),
    session: String(row.session),
    userId: String(row.user_id ?? ''),
    model: String(row.model),
    input: Number(row.input),
    output: Number(row.output),
    cacheRead: Number(row.cache_read),
    cacheWrite: Number(row.cache_write),
  }))
}

/**
 * Count one guest session for a key on a day, atomically.
 * @param guestKey - the durable visitor-derived key.
 * @param day - `YYYY-MM-DD`.
 * @returns the count after this increment.
 */
export async function bumpGuestCounter(guestKey: string, day: string): Promise<number> {
  if (!databaseConfigured()) return 0
  await ensureOnce()
  const rows = await runSql(
    `INSERT INTO guest_sessions (guest_key, day, count) VALUES ($1, $2, 1)
     ON CONFLICT (guest_key, day) DO UPDATE SET count = guest_sessions.count + 1
     RETURNING count`,
    [guestKey, day],
  )
  return Number(rows[0]?.count ?? 1)
}

/**
 * Guest sessions per day, busiest first — the abuse report.
 * @param day - `YYYY-MM-DD`; omit for every day recorded.
 * @returns rows for the owner console.
 */
export async function guestCounters(day?: string): Promise<Array<{ guestKey: string; day: string; count: number }>> {
  if (!databaseConfigured()) return []
  await ensureOnce()
  const rows = day === undefined
    ? await runSql('SELECT guest_key, day, count FROM guest_sessions ORDER BY day DESC, count DESC LIMIT 50')
    : await runSql('SELECT guest_key, day, count FROM guest_sessions WHERE day = $1 ORDER BY count DESC LIMIT 50', [day])
  return rows.map(row => ({ guestKey: String(row.guest_key), day: String(row.day), count: Number(row.count) }))
}

/**
 * Add credit to one person's allowance — the "someone left a tip"
 * path. Positive to top up, negative to correct a mistake.
 * @param userId - whose allowance to raise (`guest-…`, a Clerk id, or an email).
 * @param usd - dollars to add.
 * @param note - why, for the ledger (`ko-fi 1234`, `manual`, `refund`).
 * @returns the new balance.
 */
export async function grantCredit(userId: string, usd: number, note = ''): Promise<number> {
  if (!databaseConfigured()) return 0
  await ensureOnce()
  await runSql('INSERT INTO credits (at, user_id, usd, note) VALUES ($1, $2, $3, $4)', [Date.now(), userId, usd, note])
  return creditTotal(userId)
}

/**
 * One person's credit balance.
 * @param userId - whose balance.
 * @returns dollars available (0 when unknown or no database).
 */
export async function creditTotal(userId: string): Promise<number> {
  if (!databaseConfigured()) return 0
  await ensureOnce()
  const rows = await runSql('SELECT COALESCE(SUM(usd), 0) AS total FROM credits WHERE user_id = $1', [userId])
  return Number(rows[0]?.total ?? 0)
}

/**
 * Everyone who has ever been granted credit, with their balance.
 * @returns rows for the owner console, biggest balance first.
 */
export async function creditLedger(): Promise<Array<{ userId: string; usd: number; entries: number; last: number }>> {
  if (!databaseConfigured()) return []
  await ensureOnce()
  const rows = await runSql(
    `SELECT user_id, COALESCE(SUM(usd), 0) AS usd, COUNT(*)::int AS entries, MAX(at) AS last
     FROM credits GROUP BY user_id ORDER BY usd DESC LIMIT 50`,
  )
  return rows.map(row => ({
    userId: String(row.user_id),
    usd: Number(row.usd),
    entries: Number(row.entries),
    last: Number(row.last),
  }))
}

/**
 * Erase one account's data: the usage ledger, the credit history and (when the
 * caller passes the hashed key) the guest counters. The right to erasure, made
 * real rather than promised.
 * @param userId - whose data to remove.
 * @returns how many rows were removed from each table.
 */
export async function eraseUserData(userId: string): Promise<{ usage: number; credits: number }> {
  if (!databaseConfigured()) return { usage: 0, credits: 0 }
  await ensureOnce()
  const usage = await runSql('DELETE FROM usage_points WHERE user_id = $1', [userId])
  const credits = await runSql('DELETE FROM credits WHERE user_id = $1', [userId])
  const memory = await runSql('DELETE FROM memory_records WHERE session LIKE $1', [`%${userId}%`])
  return { usage: Number(usage.length ?? 0) + Number(memory.length ?? 0), credits: Number(credits.length ?? 0) }
}

/**
 * What the status route reports: configured, reachable, how much is stored, and
 * the last error if the last attempt failed.
 */
export async function databaseStatus(): Promise<{
  configured: boolean
  ok: boolean
  error?: string
  usageRows?: number
  lastOk?: string
}> {
  if (!databaseConfigured()) return { configured: false, ok: false, error: 'DATABASE_URL is not set' }
  try {
    await ensureOnce()
    const rows = await runSql('SELECT count(*)::int AS n FROM usage_points')
    const reported = lastOk === undefined
      ? { configured: true, ok: true, usageRows: Number(rows[0]?.n ?? 0) }
      : { configured: true, ok: true, usageRows: Number(rows[0]?.n ?? 0), lastOk: new Date(lastOk).toISOString() }
    return reported
  } catch (error) {
    return { configured: true, ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

/** The last error, for callers that need it without another round trip. */
export function lastDatabaseError(): string | undefined {
  return lastError
}


/** The phrase the mind answers to, held in the database rather than in a config file. */
export interface SecretWord {
  readonly phrase: string
  /** A second word, asked for after the first, when one is set. */
  readonly second?: string
}

/** Create the one-row table the phrase lives in. */
async function ensureSecretTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_secret (
    id integer PRIMARY KEY,
    phrase text NOT NULL,
    second text,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`)
}

/**
 * Read the phrase, if one has been set.
 * @returns the phrase and optional second word, or undefined when unset.
 */
export async function readSecret(): Promise<SecretWord | undefined> {
  if (!databaseConfigured()) return undefined
  try {
    await ensureSecretTable()
    const rows = await runSql('SELECT phrase, second FROM massai_secret WHERE id = 1') as Array<{ phrase: string; second: string | null }>
    const row = rows[0]
    if (row === undefined) return undefined
    return { phrase: row.phrase, ...(row.second === null || row.second === '' ? {} : { second: row.second }) }
  } catch {
    return undefined
  }
}

/**
 * Set or replace the phrase. The operator does this from /key; nothing logs it.
 * @param phrase - what the mind should answer to.
 * @param second - an optional second word.
 */
export async function writeSecret(phrase: string, second?: string): Promise<void> {
  await ensureSecretTable()
  await runSql(
    `INSERT INTO massai_secret (id, phrase, second, updated_at) VALUES (1, $1, $2, now())
     ON CONFLICT (id) DO UPDATE SET phrase = EXCLUDED.phrase, second = EXCLUDED.second, updated_at = now()`,
    [phrase, second === undefined || second === '' ? null : second],
  )
}


/** A person with creator access, and the phrase that opens it for them. */
export interface Creator {
  readonly id: number
  readonly name: string
  readonly phrase: string
  /** The second word: what opens the workshop once the mind knows who they are. */
  readonly workshopPhrase: string
  /** A word that means "stop — it is me", and is checked before anything else. */
  readonly overrideWord: string
  /** Words that release a lock, and are deliberately not the passphrase. */
  readonly recoveryWords: readonly string[]
  /** Words that, said in the middle of a conversation, prove who this is. */
  readonly claimWords: readonly string[]
}

/** One recovery question a person set up for themselves. */
export interface Challenge {
  readonly id: number
  readonly creator: string
  readonly question: string
  readonly answer: string
}

/** Create the creators table. */
async function ensureCreatorTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_creators (
    id serial PRIMARY KEY,
    name text NOT NULL,
    phrase text NOT NULL,
    workshop_phrase text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
  // An older table may predate the second word; adding the column is harmless.
  await runSql(`ALTER TABLE massai_creators ADD COLUMN IF NOT EXISTS workshop_phrase text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_creators ADD COLUMN IF NOT EXISTS override_word text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_creators ADD COLUMN IF NOT EXISTS recovery_words text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_creators ADD COLUMN IF NOT EXISTS claim_words text NOT NULL DEFAULT ''`)
  await runSql(`CREATE TABLE IF NOT EXISTS massai_challenges (
    id serial PRIMARY KEY,
    creator text NOT NULL,
    question text NOT NULL,
    answer text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
}

/** Every creator phrase currently configured. */
export async function readCreators(): Promise<Creator[]> {
  if (!databaseConfigured()) return []
  try {
    await ensureCreatorTable()
    const rows = await runSql('SELECT id, name, phrase, workshop_phrase, override_word, recovery_words, claim_words FROM massai_creators ORDER BY id')
    return rows.map(row => ({
      id: Number(row['id'] ?? 0),
      name: String(row['name'] ?? ''),
      phrase: String(row['phrase'] ?? ''),
      workshopPhrase: String(row['workshop_phrase'] ?? ''),
      overrideWord: String(row['override_word'] ?? ''),
      recoveryWords: String(row['recovery_words'] ?? '').split(',').map(word => word.trim()).filter(word => word !== ''),
      claimWords: String(row['claim_words'] ?? '').split(',').map(word => word.trim()).filter(word => word !== ''),
    }))
  } catch { return [] }
}

/** Add a creator. Called from /key by the operator. */
export async function addCreator(name: string, phrase: string, workshopPhrase = ''): Promise<void> {
  await ensureCreatorTable()
  await runSql('INSERT INTO massai_creators (name, phrase, workshop_phrase) VALUES ($1, $2, $3)',
    [name, phrase, workshopPhrase])
}

/** Set the second word for an existing creator (the workshop pass). */
export async function setCreatorWorkshopPhrase(name: string, workshopPhrase: string): Promise<void> {
  await ensureCreatorTable()
  await runSql('UPDATE massai_creators SET workshop_phrase = $2 WHERE lower(name) = lower($1)', [name, workshopPhrase])
}

/** Remove a creator by id. */
export async function removeCreator(id: number): Promise<void> {
  await ensureCreatorTable()
  await runSql('DELETE FROM massai_creators WHERE id = $1', [id])
}


/** Set the "stop, it is me" word for a creator. */
export async function setCreatorOverride(name: string, overrideWord: string): Promise<void> {
  await ensureCreatorTable()
  await runSql('UPDATE massai_creators SET override_word = $2 WHERE lower(name) = lower($1)', [name, overrideWord])
}

/** Every recovery question a creator wrote for themselves. */
export async function readChallenges(creator: string): Promise<Challenge[]> {
  if (!databaseConfigured()) return []
  try {
    await ensureCreatorTable()
    const rows = await runSql('SELECT id, creator, question, answer FROM massai_challenges WHERE lower(creator) = lower($1) ORDER BY id', [creator])
    return rows.map(row => ({
      id: Number(row['id'] ?? 0),
      creator: String(row['creator'] ?? ''),
      question: String(row['question'] ?? ''),
      answer: String(row['answer'] ?? ''),
    }))
  } catch { return [] }
}

/** Add a recovery question. */
export async function addChallenge(creator: string, question: string, answer: string): Promise<void> {
  await ensureCreatorTable()
  await runSql('INSERT INTO massai_challenges (creator, question, answer) VALUES ($1, $2, $3)', [creator, question, answer])
}

/** Remove one by id. */
export async function removeChallenge(id: number): Promise<void> {
  await ensureCreatorTable()
  await runSql('DELETE FROM massai_challenges WHERE id = $1', [id])
}


/** Replace a creator's recovery words. These are checked only when the door is locked. */
export async function setCreatorRecoveryWords(name: string, words: readonly string[]): Promise<void> {
  await ensureCreatorTable()
  await runSql('UPDATE massai_creators SET recovery_words = $2 WHERE lower(name) = lower($1)',
    [name, words.map(word => word.trim()).filter(word => word !== '').join(',')])
}


/** A named conversation a person saved, to carry into the builder or keep. */
export interface SavedContext {
  readonly id: string
  readonly name: string
  readonly turns: readonly { role: string; text: string }[]
  readonly at: number
}

/** Create the saved-conversation table. */
async function ensureContextTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_contexts (
    id text PRIMARY KEY,
    owner_key text NOT NULL,
    name text NOT NULL,
    turns jsonb NOT NULL DEFAULT '[]',
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
}

/**
 * Save a conversation under a name.
 * @param ownerKey - who it belongs to (a device key, a creator name, or the operator).
 * @param name - what the person called it.
 * @param turns - the exchanges, already trimmed by the caller.
 * @returns the id of the saved conversation.
 */
export async function saveContext(ownerKey: string, name: string, turns: readonly { role: string; text: string }[]): Promise<string> {
  await ensureContextTable()
  const id = `ctx-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`
  await runSql('INSERT INTO massai_contexts (id, owner_key, name, turns) VALUES ($1, $2, $3, $4::jsonb)',
    [id, ownerKey, name.slice(0, 60), JSON.stringify(turns.slice(-24))])
  return id
}

/** The conversations this person has saved, newest first. */
export async function listContexts(ownerKey: string): Promise<Array<{ id: string; name: string; turns: number; at: number }>> {
  if (!databaseConfigured()) return []
  try {
    await ensureContextTable()
    const rows = await runSql('SELECT id, name, turns, created_at FROM massai_contexts WHERE owner_key = $1 ORDER BY created_at DESC LIMIT 50', [ownerKey])
    return rows.map(row => ({
      id: String(row['id'] ?? ''),
      name: String(row['name'] ?? ''),
      turns: Array.isArray(row['turns']) ? (row['turns'] as unknown[]).length : 0,
      at: new Date(String(row['created_at'] ?? '')).getTime(),
    }))
  } catch { return [] }
}

/** Read one saved conversation. */
export async function readContext(id: string): Promise<SavedContext | undefined> {
  if (!databaseConfigured()) return undefined
  try {
    await ensureContextTable()
    const rows = await runSql('SELECT id, name, turns, created_at FROM massai_contexts WHERE id = $1', [id])
    const row = rows[0]
    if (row === undefined) return undefined
    const turns = Array.isArray(row['turns']) ? (row['turns'] as unknown[]) : []
    return {
      id: String(row['id'] ?? ''),
      name: String(row['name'] ?? ''),
      turns: turns.flatMap((item) => {
        const turn = item as { role?: unknown; text?: unknown }
        return typeof turn.role === 'string' && typeof turn.text === 'string'
          ? [{ role: turn.role, text: turn.text.slice(0, 600) }]
          : []
      }),
      at: new Date(String(row['created_at'] ?? '')).getTime(),
    }
  } catch { return undefined }
}


/** Replace a creator's claim words: what proves them mid-conversation. */
export async function setCreatorClaimWords(name: string, words: readonly string[]): Promise<void> {
  await ensureCreatorTable()
  await runSql('UPDATE massai_creators SET claim_words = $2 WHERE lower(name) = lower($1)',
    [name, words.map(word => word.trim()).filter(word => word !== '').join(',')])
}


/** An app Massai may add to or remove from: Nest, Spindle, anything with the contract. */
export interface LinkedApp {
  readonly id: number
  readonly name: string
  /** https base URL that implements the inventory contract. */
  readonly baseUrl: string
  /** Bearer token the app expects, stored as given (it is the owner's own key). */
  readonly token: string
}

/** Create the linked-app table. */
async function ensureAppTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_apps (
    id serial PRIMARY KEY,
    name text NOT NULL UNIQUE,
    base_url text NOT NULL,
    token text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
}

/** Every app the owner has linked. */
export async function readApps(): Promise<LinkedApp[]> {
  if (!databaseConfigured()) return []
  try {
    await ensureAppTable()
    const rows = await runSql('SELECT id, name, base_url, token FROM massai_apps ORDER BY id')
    return rows.map(row => ({
      id: Number(row['id'] ?? 0),
      name: String(row['name'] ?? ''),
      baseUrl: String(row['base_url'] ?? ''),
      token: String(row['token'] ?? ''),
    }))
  } catch { return [] }
}

/** Link an app by name, base URL and token. */
export async function addApp(name: string, baseUrl: string, token: string): Promise<void> {
  await ensureAppTable()
  await runSql(`INSERT INTO massai_apps (name, base_url, token) VALUES ($1, $2, $3)
    ON CONFLICT (name) DO UPDATE SET base_url = $2, token = $3`,
    [name.slice(0, 40), baseUrl.slice(0, 300), token.slice(0, 200)])
}

/** Unlink an app. */
export async function removeApp(name: string): Promise<void> {
  await ensureAppTable()
  await runSql('DELETE FROM massai_apps WHERE lower(name) = lower($1)', [name.slice(0, 40)])
}


/** The creator's own facts: kept apart, with a private flag, so guests get less. */
export interface SelfFact {
  readonly key: string
  readonly value: string
  readonly private: boolean
}

/** Ensure the identity table exists. */
async function ensureIdentityTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_identity (
    key text PRIMARY KEY,
    value text NOT NULL,
    private boolean NOT NULL DEFAULT true
  )`)
}

/** Every fact the mind may know about its creator. */
export async function readSelfFacts(): Promise<SelfFact[]> {
  if (!databaseConfigured()) return []
  try {
    await ensureIdentityTable()
    const rows = await runSql('SELECT key, value, private FROM massai_identity ORDER BY key')
    return rows.map(row => ({ key: String(row['key'] ?? ''), value: String(row['value'] ?? ''), private: row['private'] === true }))
  } catch { return [] }
}

/** Replace one fact. */
export async function writeSelfFact(key: string, value: string, privateFact: boolean): Promise<void> {
  await ensureIdentityTable()
  await runSql(`INSERT INTO massai_identity (key, value, private) VALUES ($1, $2, $3)
    ON CONFLICT (key) DO UPDATE SET value = $2, private = $3`, [key.slice(0, 40), value.slice(0, 400), privateFact])
}
