/**
 * Spotify, per person and per account: sign in once, then favourites, duplicates,
 * playlists and playback are Massai's to act on — for that person only.
 *
 * Nothing here is shared between accounts: the tokens live beside the account name and
 * are sealed with the deployment secret. Playback control requires Spotify Premium;
 * library and playlist edits do not.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { runSql, databaseConfigured } from './persistence.ts'

const SCOPES = [
  'user-read-private',
  'user-read-email',
  'user-library-read',
  'user-library-modify',
  'playlist-read-private',
  'playlist-modify-private',
  'playlist-modify-public',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'streaming',
].join(' ')

export interface SpotifyTokens {
  readonly access: string
  readonly refresh: string
  readonly expires: number
}

export function spotifyConfigured(): boolean {
  return (process.env.SPOTIFY_CLIENT_ID ?? '') !== '' && (process.env.SPOTIFY_CLIENT_SECRET ?? '') !== ''
}

/** Where Spotify sends the person back. */
export function spotifyRedirect(origin: string): string {
  return origin + '/auth/spotify/callback'
}

/** The consent screen address. */
export function spotifyAuthUrl(origin: string, state: string): string {
  return 'https://accounts.spotify.com/authorize?' + new URLSearchParams({
    client_id: process.env.SPOTIFY_CLIENT_ID ?? '',
    response_type: 'code',
    redirect_uri: spotifyRedirect(origin),
    scope: SCOPES,
    state,
    show_dialog: 'true',
  }).toString()
}

function key(): Buffer {
  return createHash('sha256').update((process.env.DSH_WEB_TOKEN ?? 'massai') + ':spotify').digest()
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

export async function saveSpotifyTokens(account: string, tokens: SpotifyTokens): Promise<void> {
  if (!databaseConfigured()) return
  await ensureTable()
  await runSql(`INSERT INTO massai_links (account, provider, value) VALUES ($1, 'spotify', $2)
    ON CONFLICT (account, provider) DO UPDATE SET value = $2, updated_at = now()`,
    [account.toLowerCase(), seal(JSON.stringify(tokens))])
}

export async function readSpotifyTokens(account: string): Promise<SpotifyTokens | undefined> {
  if (!databaseConfigured() || account === '') return undefined
  try {
    await ensureTable()
    const rows = await runSql(`SELECT value FROM massai_links WHERE account = $1 AND provider = 'spotify'`, [account.toLowerCase()])
    const row = rows[0]
    if (row === undefined) return undefined
    return JSON.parse(unseal(String(row['value'] ?? ''))) as SpotifyTokens
  } catch { return undefined }
}

async function refreshTokens(tokens: SpotifyTokens): Promise<SpotifyTokens> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + Buffer.from((process.env.SPOTIFY_CLIENT_ID ?? '') + ':' + (process.env.SPOTIFY_CLIENT_SECRET ?? '')).toString('base64'),
    },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.refresh }).toString(),
    signal: AbortSignal.timeout(15_000),
  })
  const body = JSON.parse(await response.text()) as { access_token?: string; expires_in?: number; refresh_token?: string }
  if (!response.ok || typeof body.access_token !== 'string') throw new Error('spotify refresh failed')
  return {
    access: body.access_token,
    refresh: body.refresh_token ?? tokens.refresh,
    expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 - 30_000,
  }
}

/** A live access token for the in-page player, refreshed and saved as needed. */
export async function accessTokenFor(account: string): Promise<{ access: string; expiresIn: number } | undefined> {
  const tokens = await readSpotifyTokens(account)
  if (tokens === undefined) return undefined
  try {
    if (Date.now() < tokens.expires) {
      return { access: tokens.access, expiresIn: Math.max(60, Math.floor((tokens.expires - Date.now()) / 1000)) }
    }
    const fresh = await refreshTokens(tokens)
    await saveSpotifyTokens(account, fresh)
    return { access: fresh.access, expiresIn: Math.max(60, Math.floor((fresh.expires - Date.now()) / 1000)) }
  } catch { return undefined }
}

/** Hand playback to a device id (the in-page player announcing itself). */
export async function transferPlayback(account: string, tokens: SpotifyTokens, deviceId: string): Promise<void> {
  await spotifyApi(account, tokens, 'PUT', '/me/player', { device_ids: [deviceId], play: true })
}

export async function exchangeCode(code: string, origin: string): Promise<SpotifyTokens> {
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      authorization: 'Basic ' + Buffer.from((process.env.SPOTIFY_CLIENT_ID ?? '') + ':' + (process.env.SPOTIFY_CLIENT_SECRET ?? '')).toString('base64'),
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: spotifyRedirect(origin),
    }).toString(),
    signal: AbortSignal.timeout(15_000),
  })
  const body = JSON.parse(await response.text()) as { access_token?: string; refresh_token?: string; expires_in?: number }
  if (!response.ok || typeof body.access_token !== 'string' || typeof body.refresh_token !== 'string') {
    throw new Error('spotify code exchange failed')
  }
  return { access: body.access_token, refresh: body.refresh_token, expires: Date.now() + Number(body.expires_in ?? 3600) * 1000 - 30_000 }
}

/** One request, refreshed transparently and saved by the caller when the token moves. */
export async function spotifyApi(account: string, tokens: SpotifyTokens, method: string, path: string, body?: unknown): Promise<{ json: unknown; tokens: SpotifyTokens }> {
  let current = tokens
  if (Date.now() > current.expires) {
    current = await refreshTokens(current)
    await saveSpotifyTokens(account, current)
  }
  const call = async (): Promise<Response> => fetch('https://api.spotify.com/v1' + path, {
    method,
    headers: {
      authorization: 'Bearer ' + current.access,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(20_000),
  })
  let response = await call()
  if (response.status === 401) {
    current = await refreshTokens(current)
    await saveSpotifyTokens(account, current)
    response = await call()
  }
  const text = await response.text()
  let json: unknown = null
  try { json = text === '' ? null : JSON.parse(text) } catch { json = { raw: text.slice(0, 200) } }
  if (!response.ok) {
    const detail = (json as { error?: { message?: string } } | null)?.error?.message ?? 'spotify refused that'
    throw new Error(detail)
  }
  return { json, tokens: current }
}

interface TrackPage {
  items?: Array<{ track?: { id?: string; uri?: string; name?: string; artists?: Array<{ name?: string }> } }>
  next?: string | null
}

/** Saved tracks, newest first, up to a page or five. */
export async function savedTracks(account: string, tokens: SpotifyTokens, pages = 3): Promise<Array<{ id: string; uri: string; name: string; artist: string }>> {
  const out: Array<{ id: string; uri: string; name: string; artist: string }> = []
  let path = '/me/tracks?limit=50'
  let current = tokens
  for (let page = 0; page < pages; page += 1) {
    const { json } = await spotifyApi(account, current, 'GET', path)
    const body = json as TrackPage
    for (const item of body.items ?? []) {
      const track = item.track
      if (track === undefined || track.id === undefined || track.uri === undefined) continue
      out.push({
        id: track.id,
        uri: track.uri,
        name: String(track.name ?? ''),
        artist: (track.artists ?? []).map(artist => String(artist.name ?? '')).join(', '),
      })
    }
    if (body.next === null || body.next === undefined) break
    path = body.next.replace('https://api.spotify.com/v1', '')
  }
  return out
}

/** Playlists owned by this person. */
export async function playlists(account: string, tokens: SpotifyTokens): Promise<Array<{ id: string; name: string; tracks: number; owner: string }>> {
  const { json } = await spotifyApi(account, tokens, 'GET', '/me/playlists?limit=50')
  const body = json as { items?: Array<{ id?: string; name?: string; tracks?: { total?: number }; owner?: { display_name?: string } }> }
  return (body.items ?? []).filter(item => item.id !== undefined).map(item => ({
    id: String(item.id),
    name: String(item.name ?? ''),
    tracks: Number(item.tracks?.total ?? 0),
    owner: String(item.owner?.display_name ?? ''),
  }))
}

/** Remove duplicates from saved tracks: same track id appearing more than once. */
export async function dedupeSaved(account: string, tokens: SpotifyTokens): Promise<{ removed: number; duplicates: Array<{ name: string; artist: string }> }> {
  const tracks = await savedTracks(account, tokens, 5)
  const seen = new Set<string>()
  const duplicates: Array<{ id: string; name: string; artist: string }> = []
  for (const track of tracks) {
    if (seen.has(track.id)) { duplicates.push(track); continue }
    seen.add(track.id)
  }
  if (duplicates.length === 0) return { removed: 0, duplicates: [] }
  // Spotify's saved-track removal takes ids, not uris, and duplicates share an id.
  const ids = Array.from(new Set(duplicates.map(track => track.id)))
  const { tokens: fresh } = await spotifyApi(account, tokens, 'DELETE', '/me/tracks?' + new URLSearchParams({ ids: ids.join(',') }).toString())
  await saveSpotifyTokens(account, fresh)
  return { removed: duplicates.length, duplicates: duplicates.map(track => ({ name: track.name, artist: track.artist })) }
}

/** A new playlist from the saved tracks, with a name of the person's choosing. */
export async function playlistFromSaved(account: string, tokens: SpotifyTokens, name: string): Promise<{ playlist: string; tracks: number }> {
  const profile = await spotifyApi(account, tokens, 'GET', '/me')
  const id = String((profile.json as { id?: string }).id ?? '')
  if (id === '') throw new Error('spotify did not say who you are')
  const created = await spotifyApi(account, tokens, 'POST', '/users/' + encodeURIComponent(id) + '/playlists', {
    name: name.slice(0, 90), description: 'made by Massai', public: false,
  })
  const playlistId = String((created.json as { id?: string }).id ?? '')
  if (playlistId === '') throw new Error('spotify did not create the playlist')
  const tracks = await savedTracks(account, tokens, 5)
  for (let at = 0; at < tracks.length; at += 100) {
    const batch = tracks.slice(at, at + 100).map(track => track.uri)
    await spotifyApi(account, tokens, 'POST', '/playlists/' + encodeURIComponent(playlistId) + '/tracks', { uris: batch })
  }
  return { playlist: playlistId, tracks: tracks.length }
}

/** What is playing on Spotify right now. */
export async function nowPlaying(account: string, tokens: SpotifyTokens): Promise<{ title: string; artist: string; playing: boolean } | undefined> {
  const { json } = await spotifyApi(account, tokens, 'GET', '/me/player/currently-playing')
  const body = json as { is_playing?: boolean; item?: { name?: string; artists?: Array<{ name?: string }> } } | null
  if (body === null || body.item === undefined) return undefined
  return {
    title: String(body.item?.name ?? ''),
    artist: (body.item?.artists ?? []).map(artist => String(artist.name ?? '')).join(', '),
    playing: body.is_playing === true,
  }
}

/** Start a playlist on the person's active device. Premium only. */
export async function playPlaylist(account: string, tokens: SpotifyTokens, playlistId: string): Promise<void> {
  await spotifyApi(account, tokens, 'PUT', '/me/player/play', { context_uri: 'spotify:playlist:' + playlistId })
}


// --- full transport and search -------------------------------------------------
export interface TrackHit { id: string; uri: string; name: string; artist: string }
export interface PlaylistHit { id: string; uri: string; name: string; owner: string }
export interface PlayerState {
  playing: boolean
  progress: number
  duration: number
  track: TrackHit | undefined
  device: string
  volume: number
}

export async function searchTracks(account: string, tokens: SpotifyTokens, query: string): Promise<{ tracks: TrackHit[]; playlists: PlaylistHit[] }> {
  const { json } = await spotifyApi(account, tokens, 'GET', '/search?' + new URLSearchParams({ q: query.slice(0, 120), type: 'track,playlist', limit: '6' }).toString())
  const body = json as {
    tracks?: { items?: Array<{ id?: string; uri?: string; name?: string; artists?: Array<{ name?: string }> }> }
    playlists?: { items?: Array<{ id?: string; uri?: string; name?: string; owner?: { display_name?: string } }> }
  }
  const tracks = (body.tracks?.items ?? []).filter(item => item.id !== undefined && item.uri !== undefined).map(item => ({
    id: String(item.id), uri: String(item.uri), name: String(item.name ?? ''),
    artist: (item.artists ?? []).map(artist => String(artist.name ?? '')).join(', '),
  }))
  const playlists = (body.playlists?.items ?? []).filter(item => item.id !== undefined && item.uri !== undefined).map(item => ({
    id: String(item.id), uri: String(item.uri), name: String(item.name ?? ''), owner: String(item.owner?.display_name ?? ''),
  }))
  return { tracks, playlists }
}

export async function rawState(account: string, tokens: SpotifyTokens): Promise<PlayerState | undefined> {
  const { json } = await spotifyApi(account, tokens, 'GET', '/me/player')
  const body = json as {
    is_playing?: boolean; progress_ms?: number
    item?: { id?: string; uri?: string; name?: string; duration_ms?: number; artists?: Array<{ name?: string }> }
    device?: { name?: string; volume_percent?: number }
  } | null
  if (body === null) return undefined
  const item = body.item
  return {
    playing: body.is_playing === true,
    progress: Number(body.progress_ms ?? 0),
    duration: Number(item?.duration_ms ?? 0),
    track: item === undefined ? undefined : {
      id: String(item.id ?? ''), uri: String(item.uri ?? ''), name: String(item.name ?? ''),
      artist: (item.artists ?? []).map(artist => String(artist.name ?? '')).join(', '),
    },
    device: String(body.device?.name ?? ''),
    volume: Number(body.device?.volume_percent ?? 0),
  }
}

/** Play any URI: a track, playlist, album or artist. */
export async function playUri(account: string, tokens: SpotifyTokens, uri: string): Promise<void> {
  const body = uri.startsWith('spotify:track:') ? { uris: [uri] } : { context_uri: uri }
  await spotifyApi(account, tokens, 'PUT', '/me/player/play', body)
}

/** Transport and settings. Value meaning depends on the action. */
export async function control(account: string, tokens: SpotifyTokens, action: string, value: number): Promise<void> {
  if (action === 'play') { await spotifyApi(account, tokens, 'PUT', '/me/player/play'); return }
  if (action === 'pause') { await spotifyApi(account, tokens, 'PUT', '/me/player/pause'); return }
  if (action === 'next') { await spotifyApi(account, tokens, 'POST', '/me/player/next'); return }
  if (action === 'previous') { await spotifyApi(account, tokens, 'POST', '/me/player/previous'); return }
  if (action === 'seek') { await spotifyApi(account, tokens, 'PUT', '/me/player/seek?position_ms=' + Math.max(0, Math.round(value))); return }
  if (action === 'volume') { await spotifyApi(account, tokens, 'PUT', '/me/player/volume?volume_percent=' + Math.max(0, Math.min(100, Math.round(value)))); return }
  if (action === 'shuffle') { await spotifyApi(account, tokens, 'PUT', '/me/player/shuffle?state=' + (value === 1 ? 'true' : 'false')); return }
  if (action === 'repeat') { await spotifyApi(account, tokens, 'PUT', '/me/player/repeat?state=' + (value === 1 ? 'track' : value === 2 ? 'context' : 'off')); return }
  throw new Error('unknown control: ' + action)
}

/** Save whatever is playing to the person's library. */
export async function saveCurrent(account: string, tokens: SpotifyTokens): Promise<{ name: string; artist: string } | undefined> {
  const state = await rawState(account, tokens)
  if (state?.track === undefined || state.track.id === '') return undefined
  await spotifyApi(account, tokens, 'PUT', '/me/tracks?' + new URLSearchParams({ ids: state.track.id }).toString())
  return { name: state.track.name, artist: state.track.artist }
}

/** Add whatever is playing to a named playlist of theirs. */
export async function addCurrentToPlaylist(account: string, tokens: SpotifyTokens, wanted: string): Promise<{ playlist: string; track: string } | undefined> {
  const state = await rawState(account, tokens)
  if (state?.track === undefined || state.track.uri === '') return undefined
  const lists = await playlists(account, tokens)
  const match = lists.find(item => item.name.toLowerCase().indexOf(wanted.toLowerCase()) !== -1)
  if (match === undefined) return undefined
  await spotifyApi(account, tokens, 'POST', '/playlists/' + encodeURIComponent(match.id) + '/tracks', { uris: [state.track.uri] })
  return { playlist: match.name, track: state.track.name }
}

/** Every device Spotify can play on right now. */
export async function devices(account: string, tokens: SpotifyTokens): Promise<Array<{ id: string; name: string; active: boolean }>> {
  const { json } = await spotifyApi(account, tokens, 'GET', '/me/player/devices')
  const body = json as { devices?: Array<{ id?: string; name?: string; is_active?: boolean }> }
  return (body.devices ?? []).filter(device => device.id !== undefined).map(device => ({
    id: String(device.id), name: String(device.name ?? ''), active: device.is_active === true,
  }))
}
