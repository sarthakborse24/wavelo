import { brand } from '../../src/config'

type Query = Record<string, string | undefined>
export interface Event {
  httpMethod: string
  queryStringParameters?: Query | null
  headers: Query
  requireSharedLimit?: boolean
}
const host = {
  audius: 'https://api.audius.co/v1',
  jamendo: 'https://api.jamendo.com/v3.0',
  itunes: 'https://itunes.apple.com',
  musicbrainz: 'https://musicbrainz.org/ws/2',
} as const
type Provider = keyof typeof host
type Route = (id: string, q: string) => [string, Record<string, string>?]
const audiusPath =
  (path: string): Route =>
  () => [path]
const audiusSearch =
  (path: string): Route =>
  (_, q) => [path, { query: q }]
const idPath =
  (prefix: string, suffix = ''): Route =>
  (id) => [prefix + id + suffix]
const jamendoTracks = (params: Record<string, string> = {}): [string, Record<string, string>] => [
  '/tracks/',
  {
    include: 'licenses+musicinfo',
    audioformat: 'mp32',
    type: 'single albumtrack',
    imagesize: '400',
    ...params,
  },
]
const routes: Record<Provider, Record<string, Route>> = {
  audius: {
    search: audiusSearch('/tracks/search'),
    artists: audiusSearch('/users/search'),
    playlists: audiusSearch('/playlists/search'),
    trending: audiusPath('/tracks/trending'),
    resolveAlbum: (_, permalink) => ['/resolve', { url: 'https://audius.co' + permalink }],
    track: idPath('/tracks/'),
    playlist: idPath('/playlists/'),
    playlistTracks: idPath('/playlists/', '/tracks'),
    artist: idPath('/users/'),
    artistTracks: idPath('/users/', '/tracks'),
    artistAlbums: idPath('/users/', '/albums'),
    related: idPath('/users/', '/related'),
  },
  jamendo: {
    search: (_, q) => jamendoTracks({ search: q }),
    trending: () => jamendoTracks({ order: 'releasedate_desc' }),
    track: (id) => jamendoTracks({ id }),
    album: (id) => ['/albums/', { id }],
    albumTracks: (id) => jamendoTracks({ album_id: id }),
    artist: (id) => ['/artists/', { id }],
    artistTracks: (id) => jamendoTracks({ artist_id: id }),
    artistAlbums: (id) => ['/albums/', { artist_id: id }],
  },
  itunes: {
    search: (_, q) => ['/search', { term: q, media: 'music', entity: 'song' }],
    track: (id) => ['/lookup', { id, entity: 'song' }],
    album: (id) => ['/lookup', { id, entity: 'song' }],
    artist: (id) => ['/lookup', { id, entity: 'album' }],
  },
  musicbrainz: {
    search: (_, q) => ['/recording', { query: 'recording:"' + q.replace(/["\\]/g, ' ') + '"' }],
    track: (id) => ['/recording/' + id, { inc: 'artists+releases+genres' }],
    album: (id) => ['/release/' + id, { inc: 'recordings+artist-credits' }],
    group: (id) => ['/release-group/' + id, { inc: 'releases+artist-credits' }],
    artist: (id) => ['/artist/' + id, { inc: 'release-groups' }],
    artistTracks: (id) => ['/recording', { artist: id, inc: 'artist-credits+releases' }],
  },
}
const safeHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
}
const memory = new Map<string, { body: string; expires: number }>()
const pending = new Map<string, Promise<string>>()
const limits = new Map<string, { count: number; until: number }>()
let mbQueue = Promise.resolve()
let lastMb = 0
let mbPending = 0
const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))
function error(statusCode: number, message: string) {
  return {
    statusCode,
    headers: { ...safeHeaders, 'Cache-Control': 'no-store' },
    body: JSON.stringify({ error: message }),
  }
}
function success(body: string) {
  return {
    statusCode: 200,
    headers: {
      ...safeHeaders,
      'Cache-Control': 'public, max-age=60',
      'Netlify-CDN-Cache-Control': 'public, durable, s-maxage=600, stale-while-revalidate=120',
    },
    body,
  }
}
function rateLimit(ip: string) {
  const now = Date.now()
  const hit = limits.get(ip)
  if (hit && hit.until > now) {
    hit.count++
    return hit.count <= 100
  }
  if (limits.size >= 3500) {
    for (const [key, value] of limits) {
      if (value.until <= now) limits.delete(key)
    }
  }
  if (limits.size >= 3500) return false
  limits.set(ip, { count: 1, until: now + 60000 })
  return true
}
async function sharedMusicbrainzSlot(required: boolean) {
  const db = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const token = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!db || !token) {
    if (required) throw new Error('Shared rate limit is unavailable')
    return
  }
  const reply = await fetch(new URL('/rest/v1/rpc/claim_musicbrainz_slot', db), {
    method: 'POST',
    headers: { apikey: token, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(3500),
  })
  if (!reply.ok || !(await reply.json())) throw new Error('Provider rate limit reached')
}
async function upstream(
  url: URL,
  headers: Record<string, string>,
  provider: Provider,
  requireSharedLimit: boolean,
) {
  const query = async () => {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(6500) })
    if (!res.ok) throw new Error('Provider returned ' + res.status)
    const data = await res.json()
    if (provider === 'jamendo' && data.headers?.status === 'failed')
      throw new Error('Jamendo rejected the request')
    return JSON.stringify(data)
  }
  if (provider !== 'musicbrainz') return query()
  if (mbPending >= 3) throw new Error('Catalog is busy')
  mbPending++
  const turn = mbQueue.then(async () => {
    await delay(Math.max(0, lastMb + 1100 - Date.now()))
    await sharedMusicbrainzSlot(requireSharedLimit)
    lastMb = Date.now()
    return query()
  })
  mbQueue = turn.then(
    () => undefined,
    () => undefined,
  )
  return turn.finally(() => {
    mbPending--
  })
}
export async function handler(event: Event) {
  if (event.httpMethod !== 'GET') return error(405, 'Method not allowed')
  if (!rateLimit(event.headers['x-nf-client-connection-ip'] || 'local'))
    return error(429, 'Too many requests')
  const params = event.queryStringParameters || {}
  const provider = params.provider as Provider
  const action = params.action || ''
  const id = params.id || ''
  const q = (params.q || '')
    .normalize('NFKC')
    .replace(/\p{Cc}/gu, '')
    .trim()
    .slice(0, action === 'resolveAlbum' ? 240 : 100)
  if (!Object.hasOwn(routes, provider) || !Object.hasOwn(routes[provider], action))
    return error(400, 'Unknown catalog request')
  if (id && !/^[a-zA-Z0-9-]{1,64}$/.test(id)) return error(400, 'Invalid catalog ID')
  const search = ['search', 'artists', 'playlists', 'resolveAlbum'].includes(action)
  if (action === 'resolveAlbum' && !/^\/[\w.-]+\/album\/[\w.-]+$/.test(q)) {
    return error(400, 'Invalid Audius album permalink')
  }
  if ((search && !q) || (!search && action !== 'trending' && !id))
    return error(400, 'Catalog query required')
  const [path, extra] = routes[provider][action](id, q)
  const url = new URL(host[provider] + path)
  for (const [key, value] of Object.entries(extra || {})) url.searchParams.set(key, value)
  if (search || action === 'trending' || action === 'artistTracks' || action === 'artistAlbums')
    url.searchParams.set('limit', String(Math.min(30, Math.max(1, Number(params.limit) || 18))))
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (provider === 'audius') {
    url.searchParams.set('app_name', process.env.VITE_APP_NAME || brand.name)
    if (process.env.AUDIUS_API_KEY) headers['X-API-Key'] = process.env.AUDIUS_API_KEY
  }
  if (provider === 'jamendo') {
    const key = process.env.JAMENDO_CLIENT_ID
    if (!key) return error(503, 'Jamendo is not configured')
    url.searchParams.set('client_id', key)
    url.searchParams.set('format', 'json')
  }
  if (provider === 'musicbrainz') {
    const contact = process.env.MUSICBRAINZ_CONTACT
    if (!contact) return error(503, 'MusicBrainz is not configured')
    url.searchParams.set('fmt', 'json')
    headers['User-Agent'] = brand.name + '/1.0 (' + contact + ')'
  }
  const key = url.href
  try {
    const cached = memory.get(key)
    if (cached && cached.expires > Date.now()) return success(cached.body)
    const existing = pending.get(key)
    if (existing) return success(await existing)
    const work = upstream(url, headers, provider, event.requireSharedLimit === true)
    pending.set(key, work)
    try {
      const body = await work
      if (memory.size >= 256) memory.delete(memory.keys().next().value!)
      memory.set(key, { body, expires: Date.now() + 600000 })
      return success(body)
    } finally {
      pending.delete(key)
    }
  } catch {
    return error(503, 'Catalog temporarily unavailable')
  }
}
