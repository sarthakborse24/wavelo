import { safeUrl } from '@/lib/format'
import { providers, type AlbumRef, type ArtistRef, type Track } from '@/types/music'
import { check, database, initializeDatabase } from './client'
export interface Profile {
  id: string
  display_name: string
  username?: string
  avatar_url?: string
}
export interface Playlist {
  id: string
  owner_id: string
  name: string
  description: string
  cover_url: string | null
  is_public: boolean
  updated_at: string
}
export interface PlaylistDetail extends Playlist {
  tracks: Track[]
}
export interface HistoryItem {
  id: string
  track: Track
  played_at: string
  duration_played_ms: number
}
export interface RecentSearch {
  id: string
  query: string
}
export interface LibraryData {
  profile?: Profile
  playlists: Playlist[]
  likes: Track[]
  artists: ArtistRef[]
  albums: AlbumRef[]
  history: HistoryItem[]
}
export const emptyLibrary: LibraryData = {
  playlists: [],
  likes: [],
  artists: [],
  albums: [],
  history: [],
}
type SnapshotRow = { tracks_cache: { payload: Track } | null }
function snapshot(track: Track): Track | undefined {
  if (
    !track ||
    typeof track.title !== 'string' ||
    !Array.isArray(track.artists) ||
    !track.artworkUrl ||
    !providers.includes(track.provider)
  )
    return undefined
  const url = safeUrl(track.streamUrl)
  const origin = url && url.startsWith('https://') ? new URL(url).hostname : ''
  const allowed =
    (track.provider === 'audius' && origin === 'api.audius.co') ||
    (track.provider === 'jamendo' && origin.endsWith('.jamendo.com'))
  const art = {
    sm: safeUrl(track.artworkUrl.sm) || '',
    md: safeUrl(track.artworkUrl.md) || '',
    lg: safeUrl(track.artworkUrl.lg) || '',
  }
  return {
    ...track,
    artworkUrl: art,
    streamUrl: allowed ? url : undefined,
    sourceUrl: safeUrl(track.sourceUrl) || '',
    artists: track.artists
      .filter((a) => typeof a?.id === 'string' && typeof a.name === 'string')
      .map((a) => ({ ...a, sourceUrl: safeUrl(a.sourceUrl) })),
    playbackType: allowed ? track.playbackType : track.promotionalPreview ? 'preview' : 'none',
  }
}
const rowTrack = (row: SnapshotRow) =>
  row.tracks_cache?.payload ? snapshot(row.tracks_cache.payload) : undefined
async function saveSnapshot(track: Track) {
  const db = database()
  const payload = snapshot(track)
  if (!payload) throw new Error('Track is unavailable.')
  const { error } = await db.rpc('record_track_snapshot', { snapshot: payload })
  check(error)
}
export async function loadLibrary(user: string): Promise<LibraryData> {
  const db = database()
  const [profile, playlists, likes, artists, albums, history] = await Promise.all([
    db.from('profiles').select('*').eq('id', user).maybeSingle(),
    db.from('playlists').select('*').eq('owner_id', user).order('updated_at', { ascending: false }),
    db
      .from('liked_tracks')
      .select('tracks_cache(payload)')
      .eq('user_id', user)
      .order('created_at', { ascending: false }),
    db
      .from('followed_artists')
      .select('artist_snapshot')
      .eq('user_id', user)
      .order('created_at', { ascending: false }),
    db
      .from('saved_albums')
      .select('album_snapshot')
      .eq('user_id', user)
      .order('created_at', { ascending: false }),
    db
      .from('listening_history')
      .select('id,played_at,duration_played_ms,tracks_cache(payload)')
      .eq('user_id', user)
      .order('played_at', { ascending: false })
      .limit(500),
  ])
  for (const res of [profile, playlists, likes, artists, albums, history]) check(res.error)
  return {
    profile: profile.data || undefined,
    playlists: playlists.data || [],
    likes: ((likes.data || []) as unknown as SnapshotRow[]).flatMap((row) => {
      const t = rowTrack(row)
      return t ? [t] : []
    }),
    artists: (artists.data || []).map((row) => row.artist_snapshot as ArtistRef),
    albums: (albums.data || []).map((row) => row.album_snapshot as AlbumRef),
    history: ((history.data || []) as unknown as (SnapshotRow & Omit<HistoryItem, 'track'>)[]).flatMap(
      (row) => {
        const t = rowTrack(row)
        return t
          ? [
              {
                id: row.id,
                track: t,
                played_at: row.played_at,
                duration_played_ms: row.duration_played_ms,
              },
            ]
          : []
      },
    ),
  }
}
export async function loadPlaylist(id: string): Promise<PlaylistDetail> {
  await initializeDatabase()
  const db = database()
  const { data, error } = await db
    .from('playlists')
    .select('*,playlist_tracks(position,tracks_cache(payload))')
    .eq('id', id)
    .single()
  check(error)
  if (!data) throw new Error('Playlist unavailable.')
  const { playlist_tracks, ...playlist } = data
  return {
    ...playlist,
    tracks: ((playlist_tracks || []) as unknown as (SnapshotRow & { position: number })[])
      .sort((a, b) => a.position - b.position)
      .flatMap((row) => {
        const t = rowTrack(row)
        return t ? [t] : []
      }),
  }
}
export async function writeLike(user: string, track: Track, like: boolean) {
  const db = database()
  if (like) await saveSnapshot(track)
  const response = like
    ? await db
        .from('liked_tracks')
        .upsert({ user_id: user, track_id: track.id }, { ignoreDuplicates: true })
    : await db.from('liked_tracks').delete().eq('user_id', user).eq('track_id', track.id)
  check(response.error)
}
export async function writePlaylistTrack(id: string, track: Track, add: boolean) {
  const db = database()
  if (add) await saveSnapshot(track)
  check(
    (
      await db.rpc('change_playlist_track', {
        p_id: id,
        t_id: track.id,
        operation: add ? 'add' : 'remove',
      })
    ).error,
  )
}
export async function recordHistory(track: Track, ms: number) {
  await saveSnapshot(track)
  check(
    (await database().from('listening_history').insert({ track_id: track.id, duration_played_ms: ms }))
      .error,
  )
}
export async function uploadImage(
  bucket: 'avatars' | 'playlist-covers',
  user: string,
  file: File,
  key: string,
) {
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  const ext = extensions[file.type]
  if (!ext || file.size > 5 * 1024 * 1024)
    throw new Error('Choose a JPEG, PNG or WebP image under 5 MB.')
  const storage = database().storage.from(bucket)
  const path = user + '/' + key + '.' + ext
  check((await storage.upload(path, file, { upsert: true, cacheControl: '300' })).error)
  return storage.getPublicUrl(path).data.publicUrl + '?v=' + Date.now()
}
