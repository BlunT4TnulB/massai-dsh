/**
 * Accounts: a person, their own model key, and a mind that knows them on any device.
 *
 * A guest talks to Massai with the operator's free tiers. A signed-up person brings their
 * own provider key — which must not be a browser-local paste, or it is lost the moment they
 * pick up another device. So the key lives with the account, encrypted at rest with a key
 * derived from the deployment secret, and the browser only ever holds a signed name cookie.
 *
 * @module @deepseek-ai/dsh-hosted-signin/accounts
 */

import { createHash, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { databaseConfigured, runSql } from './persistence.ts'

/** One signed-up person. */
export interface Account {
  readonly name: string
  readonly provider: string
  /** The provider key, decrypted, for this request only. */
  readonly apiKey: string
  /** What the mind calls them: set during onboarding, changeable later. */
  readonly nickname: string
  /** Their preferred voice, 0 plain assistant · 1 oracle. */
  readonly tone: number
  /** How long answers should be: brief, balanced or deep. */
  readonly style: string
  /** What they are here for: ask, build or both. */
  readonly intent: string
  /** Where a sign-in should land them: mind or ask. */
  readonly landing: string
  /** A stable id they can see and share, so the mind can recognise them by it. */
  readonly memberId: string
  /** Their standing, in their own words: guest, the regular, mastermind… */
  readonly title: string
  /** How the mind knows it is them, beyond the sign-in word. */
  readonly identityPhrase: string
  /** Words that prove them mid-conversation. */
  readonly claimWords: readonly string[]
  /** Words that recover the account if the sign-in word is forgotten. */
  readonly recoveryWords: readonly string[]
  readonly createdAt: number
}

/** The providers a person may bring a key for. */
export const ACCOUNT_PROVIDERS = ['deepseek', 'groq', 'gemini', 'openrouter'] as const

/** Which table this module owns. */
async function ensureAccountTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_accounts (
    name_key text PRIMARY KEY,
    name text NOT NULL,
    word text NOT NULL,
    provider text NOT NULL DEFAULT '',
    api_key text NOT NULL DEFAULT '',
    nickname text NOT NULL DEFAULT '',
    tone real NOT NULL DEFAULT 0.6,
    style text NOT NULL DEFAULT 'balanced',
    intent text NOT NULL DEFAULT 'both',
    landing text NOT NULL DEFAULT 'mind',
    member_id text NOT NULL DEFAULT '',
    title text NOT NULL DEFAULT '',
    identity_phrase text NOT NULL DEFAULT '',
    claim_words text NOT NULL DEFAULT '',
    recovery_words text NOT NULL DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now()
  )`)
  // Older tables predate the essentials; adding columns is harmless.
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS nickname text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS tone real NOT NULL DEFAULT 0.6`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS style text NOT NULL DEFAULT 'balanced'`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS intent text NOT NULL DEFAULT 'both'`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS landing text NOT NULL DEFAULT 'mind'`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS member_id text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS google_sub text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS identity_phrase text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS claim_words text NOT NULL DEFAULT ''`)
  await runSql(`ALTER TABLE massai_accounts ADD COLUMN IF NOT EXISTS recovery_words text NOT NULL DEFAULT ''`)
}

/** The key used to seal provider keys at rest. Derived, never stored. */
function sealingKey(): Buffer | undefined {
  const token = process.env.DSH_WEB_TOKEN ?? ''
  if (token === '') return undefined
  return createHash('sha256').update(`massai-account:${token}`).digest()
}

/** Seal a provider key for storage. */
function seal(plain: string): string {
  const key = sealingKey()
  if (key === undefined) return ''
  const iv = randomBytes(12)
  const cipher = createCipher(iv, key, plain)
  return `${iv.toString('base64url')}.${cipher.toString('base64url')}`
}

/** Open a sealed provider key. */
function unseal(sealed: string): string {
  const key = sealingKey()
  if (key === undefined || sealed === '') return ''
  const [ivText, bodyText] = sealed.split('.')
  if (ivText === undefined || bodyText === undefined) return ''
  try {
    return openCipher(Buffer.from(ivText, 'base64url'), key, Buffer.from(bodyText, 'base64url'))
  } catch { return '' }
}

// AES-256-GCM with node's webcrypto-free primitives, kept local so the module stays small.
import { createCipheriv, createDecipheriv } from 'node:crypto'
function createCipher(iv: Buffer, key: Buffer, plain: string): Buffer {
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([encrypted, cipher.getAuthTag()])
}
function openCipher(iv: Buffer, key: Buffer, body: Buffer): string {
  const tag = body.subarray(body.length - 16)
  const data = body.subarray(0, body.length - 16)
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

/** A word, hashed with a per-account salt. */
function hashWord(word: string): string {
  const salt = randomBytes(16).toString('hex')
  return `${salt}:${scryptSync(word, salt, 32).toString('hex')}`
}

/** Whether a word opens an account. */
function wordMatches(word: string, stored: string): boolean {
  const [salt, digest] = stored.split(':')
  if (salt === undefined || digest === undefined) return false
  try {
    const expected = Buffer.from(digest, 'hex')
    const actual = scryptSync(word, salt, 32)
    return expected.byteLength === actual.byteLength && timingSafeEqual(expected, actual)
  } catch { return false }
}

/** The normalised lookup key for a name. */
function nameKeyOf(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Find an account by name. */
export async function findAccount(name: string): Promise<Account | undefined> {
  if (!databaseConfigured() || name.trim() === '') return undefined
  try {
    await ensureAccountTable()
    const rows = await runSql('SELECT name, provider, api_key, nickname, tone, style, intent, landing, member_id, title, identity_phrase, claim_words, recovery_words, created_at FROM massai_accounts WHERE name_key = $1',
      [nameKeyOf(name)])
    const row = rows[0]
    if (row === undefined) return undefined
    return {
      name: String(row['name'] ?? ''),
      provider: String(row['provider'] ?? ''),
      apiKey: unseal(String(row['api_key'] ?? '')),
      nickname: String(row['nickname'] ?? ''),
      tone: Number(row['tone'] ?? 0.6),
      style: String(row['style'] ?? 'balanced'),
      intent: String(row['intent'] ?? 'both'),
      landing: String(row['landing'] ?? 'mind'),
      memberId: String(row['member_id'] ?? ''),
      title: String(row['title'] ?? ''),
      identityPhrase: String(row['identity_phrase'] ?? ''),
      claimWords: String(row['claim_words'] ?? '').split(',').map(word => word.trim()).filter(word => word !== ''),
      recoveryWords: String(row['recovery_words'] ?? '').split(',').map(word => word.trim()).filter(word => word !== ''),
      createdAt: new Date(String(row['created_at'] ?? '')).getTime(),
    }
  } catch { return undefined }
}

/** Create an account. */
export async function createAccount(name: string, word: string, provider: string, apiKey: string): Promise<Account> {
  await ensureAccountTable()
  const finalProvider = (ACCOUNT_PROVIDERS as readonly string[]).includes(provider) ? provider : 'deepseek'
  const memberId = `m-${randomBytes(4).toString('hex')}`
  await runSql(`INSERT INTO massai_accounts (name_key, name, word, provider, api_key, member_id)
    VALUES ($1, $2, $3, $4, $5, $6)`,
    [nameKeyOf(name), name.trim().slice(0, 40), hashWord(word), finalProvider, apiKey === '' ? '' : seal(apiKey), memberId])
  const created = await findAccount(name)
  if (created === undefined) throw new Error('the account could not be read back')
  return created
}

/** Whether a name already exists. */
export async function accountExists(name: string): Promise<boolean> {
  return (await findAccount(name)) !== undefined
}

/** Sign in by name and word. */
export async function verifyAccount(name: string, word: string): Promise<Account | undefined> {
  if (!databaseConfigured()) return undefined
  try {
    await ensureAccountTable()
    const rows = await runSql('SELECT name, word FROM massai_accounts WHERE name_key = $1', [nameKeyOf(name)])
    const row = rows[0]
    if (row === undefined) return undefined
    if (!wordMatches(word, String(row['word'] ?? ''))) return undefined
    return await findAccount(String(row['name'] ?? name))
  } catch { return undefined }
}

/** Replace the provider key on an account. */
export async function setAccountKey(name: string, provider: string, apiKey: string): Promise<void> {
  await ensureAccountTable()
  const finalProvider = (ACCOUNT_PROVIDERS as readonly string[]).includes(provider) ? provider : 'deepseek'
  await runSql('UPDATE massai_accounts SET provider = $2, api_key = $3 WHERE name_key = $1',
    [nameKeyOf(name), finalProvider, apiKey === '' ? '' : seal(apiKey)])
}

/** How many people have signed up: a number for the owner, nothing about who. */
export async function countAccounts(): Promise<number> {
  if (!databaseConfigured()) return 0
  try {
    await ensureAccountTable()
    const rows = await runSql('SELECT count(*)::int AS n FROM massai_accounts')
    return Number(rows[0]?.['n'] ?? 0)
  } catch { return 0 }
}

/** The signed member cookie for a name. */
export function memberCookie(name: string): string {
  const token = process.env.DSH_WEB_TOKEN ?? ''
  const body = Buffer.from(name, 'utf8').toString('base64url')
  const seal = createHmac('sha256', token).update(`member:${name}`).digest('hex').slice(0, 32)
  return `dsh_member=${body}.${seal}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 365}`
}

/** Which member this browser is signed in as, if any. */
export function memberFromCookie(cookieHeader: string): string {
  const match = /(?:^|;\s*)dsh_member=([^;]+)/.exec(cookieHeader)
  if (match === null || match[1] === undefined) return ''
  const [body, seal] = match[1].split('.')
  if (body === undefined || seal === undefined) return ''
  let name = ''
  try { name = Buffer.from(body, 'base64url').toString('utf8') } catch { return '' }
  const token = process.env.DSH_WEB_TOKEN ?? ''
  const expected = createHmac('sha256', token).update(`member:${name}`).digest('hex').slice(0, 32)
  return seal === expected ? name : ''
}


/** The essentials a person fills in after signing up: what it calls them, and how it behaves. */
export async function setAccountProfile(
  name: string,
  profile: {
    nickname: string; tone: number; style: string; intent: string; landing: string
    title: string; identityPhrase: string; claimWords: readonly string[]; recoveryWords: readonly string[]
  },
): Promise<void> {
  await ensureAccountTable()
  const nickname = profile.nickname.trim().slice(0, 40)
  const tone = Number.isFinite(profile.tone) ? Math.max(0, Math.min(1, profile.tone)) : 0.6
  const style = ['brief', 'balanced', 'deep'].includes(profile.style) ? profile.style : 'balanced'
  const intent = ['ask', 'build', 'both'].includes(profile.intent) ? profile.intent : 'both'
  const landing = ['mind', 'ask'].includes(profile.landing) ? profile.landing : 'mind'
  const title = profile.title.trim().slice(0, 40)
  const identityPhrase = profile.identityPhrase.trim().toLowerCase().slice(0, 120)
  const claimWords = profile.claimWords.map(word => word.trim().toLowerCase()).filter(word => word.length >= 4).slice(0, 6).join(',')
  const recoveryWords = profile.recoveryWords.map(word => word.trim().toLowerCase()).filter(word => word.length >= 4).slice(0, 8).join(',')
  await runSql(`UPDATE massai_accounts
    SET nickname = $2, tone = $3, style = $4, intent = $5, landing = $6,
        title = $7, identity_phrase = $8, claim_words = $9, recovery_words = $10
    WHERE name_key = $1`,
    [nameKeyOf(name), nickname, tone, style, intent, landing, title, identityPhrase, claimWords, recoveryWords])
}


/** Replace the sign-in word, after a recovery word has proved the account. */
export async function setAccountWord(name: string, newWord: string): Promise<void> {
  await ensureAccountTable()
  await runSql('UPDATE massai_accounts SET word = $2 WHERE name_key = $1',
    [nameKeyOf(name), hashWord(newWord)])
}

/** Whether a recovery word belongs to this account: the way back in when the word is lost. */
export async function verifyRecoveryWord(name: string, word: string): Promise<boolean> {
  const account = await findAccount(name)
  if (account === undefined) return false
  const said = word.trim().toLowerCase()
  return account.recoveryWords.some(candidate => candidate.toLowerCase() === said)
}


/** Create or find the account that a Google identity owns. */
export async function findAccountByEmail(email: string): Promise<{ name: string; email: string; nickname: string } | undefined> {
  if (!databaseConfigured() || email === '') return undefined
  try {
    await ensureAccountTable()
    const rows = await runSql(`SELECT name, email, nickname FROM massai_accounts WHERE lower(email) = lower($1) LIMIT 1`, [email])
    const row = rows[0]
    return row === undefined ? undefined : {
      name: String(row['name'] ?? ''),
      email: String(row['email'] ?? ''),
      nickname: String(row['nickname'] ?? ''),
    }
  } catch { return undefined }
}

/** Link the Google identity to an account row, creating a name when needed. */
export async function upsertGoogleAccount(email: string, subject: string, displayName: string): Promise<string | undefined> {
  if (!databaseConfigured() || email === '') return undefined
  try {
    await ensureAccountTable()
    const existing = await findAccountByEmail(email)
    if (existing !== undefined) {
      await runSql(`UPDATE massai_accounts SET google_sub = $2 WHERE lower(email) = lower($1)`, [email, subject])
      return existing.name
    }
    // A name the mind can speak: first word of the Google display name, made unique.
    const base = (displayName.trim().split(/\s+/)[0] || email.split('@')[0] || 'friend').slice(0, 24)
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const candidate = attempt === 0 ? base : base + ' ' + (attempt + 1)
      const taken = await runSql('SELECT 1 FROM massai_accounts WHERE lower(name) = lower($1)', [candidate])
      if (taken.length > 0) continue
      await runSql(`INSERT INTO massai_accounts (name_key, name, email, google_sub, nickname, word, provider, api_key, member_id)
        VALUES (lower($1), $1, $2, $3, $1, '', '', '', $4)`,
        [candidate, email, subject, 'm-' + Math.random().toString(16).slice(2, 10)])
      return candidate
    }
    return undefined
  } catch { return undefined }
}
