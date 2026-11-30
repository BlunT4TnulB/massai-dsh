/**
 * Google Drive, per person. Each person connects their own account with the narrowest
 * useful scope (drive.file: only files Massai creates or that were opened with it), and
 * can back up notes there. Nobody can read anyone else's drive through this.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { runSql, databaseConfigured } from './persistence.ts'

const SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file'

export interface DriveTokens {
  readonly access: string
  readonly refresh: string
  readonly expires: number
}

export function driveConfigured(): boolean {
  return (process.env.GOOGLE_CLIENT_ID ?? '') !== '' && (process.env.GOOGLE_CLIENT_SECRET ?? '') !== ''
}

export function driveRedirect(origin: string): string {
  return origin + '/auth/google/drive/callback'
}

export function driveAuthUrl(origin: string, state: string): string {
  return 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? '',
    redirect_uri: driveRedirect(origin),
    response_type: 'code',
    scope: SCOPES,
    state,
    access_type: 'offline',
    prompt: 'consent',
  }).toString()
}

function key(): Buffer {
  return createHash('sha256').update((process.env.DSH_WEB_TOKEN ?? 'massai') + ':drive').digest()
}

function seal(value: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

function unseal(value: string): string {
  const raw = Buffer.from(value, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

async function ensureTable(): Promise<void> {
  await runSql(`CREATE TABLE IF NOT EXISTS massai_links (
    account text NOT NULL,
    provider text NOT NULL,
    value text NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (account, provider)
  )`)
}

export async function saveDriveTokens(account: string, tokens: DriveTokens): Promise<void> {
  if (!databaseConfigured()) return
  await ensureTable()
  await runSql(`INSERT INTO massai_links (account, provider, value) VALUES ($1, 'googledrive', $2)
    ON CONFLICT (account, provider) DO UPDATE SET value = $2, updated_at = now()`,
    [account.toLowerCase(), seal(JSON.stringify(tokens))])
}

export async function readDriveTokens(account: string): Promise<DriveTokens | undefined> {
  if (!databaseConfigured() || account === '') return undefined
  try {
    await ensureTable()
    const rows = await runSql(`SELECT value FROM massai_links WHERE account = $1 AND provider = 'googledrive'`, [account.toLowerCase()])
    const row = rows[0]
    if (row === undefined) return undefined
    return JSON.parse(unseal(String(row['value'] ?? ''))) as DriveTokens
  } catch { return undefined }
}

export async function exchangeDriveCode(code: string, origin: string): Promise<DriveTokens> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      redirect_uri: driveRedirect(origin),
      grant_type: 'authorization_code',
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  })
  const body = JSON.parse(await response.text()) as { access_token?: string; refresh_token?: string; expires_in?: number }
  if (!response.ok || typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') {
    throw new Error('google did not return drive tokens')
  }
  return { access: body.access_token, refresh: body.refresh_token, expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 - 30_000 }
}

async function refreshDrive(tokens: DriveTokens): Promise<DriveTokens> {
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID ?? '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      refresh_token: tokens.refresh,
      grant_type: 'refresh_token',
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  })
  const body = JSON.parse(await response.text()) as { access_token?: string; expires_in?: number }
  if (!response.ok || typeof body.access_token !== 'string') throw new Error('drive refresh failed')
  return { access: body.access_token, refresh: tokens.refresh, expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 - 30_000 }
}

/** One Drive call, refreshing transparently. */
export async function driveApi(account: string, tokens: DriveTokens, method: string, path: string, body?: unknown, contentType = 'application/json'): Promise<{ json: unknown; tokens: DriveTokens }> {
  let current = tokens
  if (Date.now() > current.expires) { current = await refreshDrive(current); await saveDriveTokens(account, current) }
  const call = async (): Promise<Response> => fetch('https://www.googleapis.com/drive/v3' + path, {
    method,
    headers: {
      authorization: 'Bearer ' + current.access,
      ...(body === undefined ? {} : { 'content-type': contentType }),
    },
    ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    signal: AbortSignal.timeout(20_000),
  })
  let response = await call()
  if (response.status === 401) { current = await refreshDrive(current); await saveDriveTokens(account, current); response = await call() }
  const text = await response.text()
  let json: unknown = null
  try { json = text === '' ? null : JSON.parse(text) } catch { json = { raw: text.slice(0, 200) } }
  if (!response.ok) throw new Error((json as { error?: { message?: string } } | null)?.error?.message ?? 'drive refused that')
  return { json, tokens: current }
}

/** The files Massai can see: the ones it made, and any opened with it. */
export async function listFiles(account: string, tokens: DriveTokens): Promise<Array<{ id: string; name: string; modified: string; size: string }>> {
  const { json } = await driveApi(account, tokens, 'GET', '/files?' + new URLSearchParams({
    q: 'trashed = false', pageSize: '25', orderBy: 'modifiedTime desc',
    fields: 'files(id,name,modifiedTime,size)',
  }).toString())
  const body = json as { files?: Array<{ id?: string; name?: string; modifiedTime?: string; size?: string }> }
  return (body.files ?? []).filter(file => file.id !== undefined).map(file => ({
    id: String(file.id), name: String(file.name ?? ''), modified: String(file.modifiedTime ?? ''), size: String(file.size ?? ''),
  }))
}

/** Save a note to Drive (a plain text file Massai owns). */
export async function saveNote(account: string, tokens: DriveTokens, name: string, text: string): Promise<{ id: string; name: string }> {
  // Refresh first if needed; the upload below is one multipart request.
  let fresh = tokens
  if (Date.now() > fresh.expires) { fresh = await refreshDrive(fresh); await saveDriveTokens(account, fresh) }
  // multipart upload: metadata then the body, in one request
  const boundary = 'massai' + randomBytes(8).toString('hex')
  const payload = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'
    + JSON.stringify({ name: name.slice(0, 120), mimeType: 'text/plain' })
    + '\r\n--' + boundary + '\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n'
    + text.slice(0, 200_000)
    + '\r\n--' + boundary + '--'
  const response = await fetch('https://www.googleapis.com/upload/drive/v3/files?' + new URLSearchParams({ uploadType: 'multipart', fields: 'id,name' }).toString(), {
    method: 'POST',
    headers: {
      authorization: 'Bearer ' + fresh.access,
      'content-type': 'multipart/related; boundary=' + boundary,
    },
    body: payload,
    signal: AbortSignal.timeout(30_000),
  })
  const body = JSON.parse(await response.text()) as { id?: string; name?: string; error?: { message?: string } }
  if (!response.ok || body.id === undefined) throw new Error(body.error?.message ?? 'drive did not save the note')
  return { id: body.id, name: body.name ?? name }
}
