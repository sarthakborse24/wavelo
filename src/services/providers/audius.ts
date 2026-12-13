import type { AlbumRef, ArtistRef, MusicProvider, PlaylistRef, Track } from '@/types/music'
import { artwork, request, unique } from './shared'
import { appName } from '@/config'

type ImageSizes = { '150x150'?: string; '480x480'?: string; '1000x1000'?: string }
export interface AudiusUser {
  id: string
  name: string
  handle: string
  profile_picture?: ImageSizes
  cover_photo?: { '640x'?: string; '2000x'?: string }
  follower_count?: number
  bio?: string
}
export interface AudiusTrack {
  id: string
  title: string
  user: AudiusUser
  artwork?: ImageSizes
  duration: number
  genre?: string
  permalink?: string
  is_streamable?: boolean
  is_stream_gated?: boolean
  is_available?: boolean
  is_unlisted?: boolean
  license?: string
  album_backlink?: { playlist_id: number; playlist_name: string; permalink: string }
  parental_warning_type?: string
}
interface AudiusPlaylist {
  id: string
  playlist_name: string
  description?: string
  user: AudiusUser
  artwork?: ImageSizes
  permalink?: string
  is_album?: boolean
  tracks?: AudiusTrack[]
  release_date?: string
}
const images = (s?: ImageSizes) => artwork(s?.['150x150'], s?.['480x480'], s?.['1000x1000'])
export const audiusArtist = (user: AudiusUser): ArtistRef => ({
  id: 'audius:' + user.id,
  name: user.name,
  artworkUrl: images(user.profile_picture),
  sourceUrl: 'https://audius.co/' + encodeURIComponent(user.handle),
  description: user.bio,
  followers: user.follower_count,
  banner: user.cover_photo?.['2000x'] || user.cover_photo?.['640x'],
})
export function normalizeAudius(raw: AudiusTrack): Track {
  const albumLink = raw.album_backlink
  const albumPermalink = albumLink?.permalink
  const albumSlug = albumPermalink?.match(/^\/([\w.-]+)\/album\/([\w.-]+)$/)
  const playable =
    raw.is_streamable !== false && !raw.is_stream_gated && raw.is_available !== false && !raw.is_unlisted
  return {
    id: 'audius:' + raw.id,
    provider: 'audius',
    title: raw.title,
    artists: [audiusArtist(raw.user)],
    durationMs: Math.max(0, raw.duration || 0) * 1000,
    artworkUrl: images(raw.artwork),
    streamUrl: playable
      ? 'https://api.audius.co/v1/tracks/' +
        encodeURIComponent(raw.id) +
        '/stream?app_name=' +
        encodeURIComponent(appName)
      : undefined,
    playbackType: playable ? 'full' : 'none',
    sourceUrl:
      'https://audius.co' +
      (raw.permalink?.startsWith('/') ? raw.permalink : '/tracks/' + encodeURIComponent(raw.id)),
    license: raw.license || undefined,
    genres: raw.genre ? [raw.genre] : [],
    explicit: raw.parental_warning_type === 'explicit',
    album:
      albumLink && albumSlug
        ? {
            id: 'audius:release.' + albumSlug[1] + '~' + albumSlug[2],
            title: albumLink.playlist_name,
            artist: audiusArtist(raw.user),
          }
        : undefined,
  }
}
function playlist(raw: AudiusPlaylist): PlaylistRef {
  return {
    id: 'audius:' + raw.id,
    title: raw.playlist_name,
    artworkUrl: images(raw.artwork),
    sourceUrl: raw.permalink ? 'https://audius.co' + raw.permalink : undefined,
    description: raw.description,
    author: raw.user?.name,
  }
}
function album(raw: AudiusPlaylist): AlbumRef {
  return {
    ...playlist(raw),
    artist: raw.user ? audiusArtist(raw.user) : undefined,
    year: raw.release_date?.slice(0, 4),
    kind: 'Album',
  }
}
async function list<T>(
  action: string,
  params: Record<string, string | number> = {},
  signal?: AbortSignal,
): Promise<T[]> {
  const { data } = await request<{ data?: T[] | T }>('audius', action, params, signal)
  return Array.isArray(data) ? data : data ? [data] : []
}
export const audiusSearch = {
  async tracks(q, { limit = 18, signal } = {}) {
    const tracks = (await list<AudiusTrack>('search', { q, limit }, signal)).map(normalizeAudius)
    return { tracks, artists: unique(tracks.flatMap((track) => track.artists)) }
  },
  async artists(q, { limit = 18, signal } = {}) {
    const users = await list<AudiusUser>('artists', { q, limit }, signal)
    return { artists: users.map(audiusArtist) }
  },
  async collections(q, { limit = 18, signal } = {}) {
    const collections = await list<AudiusPlaylist>('playlists', { q, limit }, signal)
    return {
      albums: collections.filter((p) => p.is_album).map(album),
      playlists: collections.filter((p) => !p.is_album).map(playlist),
    }
  },
} satisfies Record<'tracks' | 'artists' | 'collections', MusicProvider['search']>

export const audius: MusicProvider = {
  async search(q, options) {
    const [tracks, users, playlists] = await Promise.allSettled([
      audiusSearch.tracks(q, options),
      audiusSearch.artists(q, options),
      audiusSearch.collections(q, options),
    ])
    if (tracks.status === 'rejected' && users.status === 'rejected' && playlists.status === 'rejected')
      throw tracks.reason
    const matches = tracks.status === 'fulfilled' ? tracks.value : { tracks: [], artists: [] }
    const collections =
      playlists.status === 'fulfilled' ? playlists.value : { albums: [], playlists: [] }
    return {
      tracks: matches.tracks,
      artists: unique([
        ...(users.status === 'fulfilled' ? users.value.artists : []),
        ...matches.artists,
      ]),
      ...collections,
    }
  },
  async getTrending() {
    return (await list<AudiusTrack>('trending', { limit: 24 })).map(normalizeAudius)
  },
  async getTrack(id) {
    const [raw] = await list<AudiusTrack>('track', { id })
    if (!raw) throw new Error('Track unavailable')
    return normalizeAudius(raw)
  },
  async getAlbum(id) {
    const slug = id.match(/^release\.([\w.-]+)~([\w.-]+)$/)
    const [raw] = slug
      ? await list<AudiusPlaylist>('resolveAlbum', { q: '/' + slug[1] + '/album/' + slug[2] })
      : await list<AudiusPlaylist>('playlist', { id })
    if (!raw) throw new Error('Album unavailable')
    const tracks = raw.tracks?.length
      ? raw.tracks
      : await list<AudiusTrack>('playlistTracks', { id: raw.id })
    return { album: album(raw), tracks: tracks.map(normalizeAudius) }
  },
  async getArtistTracks(id) {
    return (await list<AudiusTrack>('artistTracks', { id })).map(normalizeAudius)
  },
  async getArtist(id) {
    const results = await Promise.allSettled([
      list<AudiusUser>('artist', { id }),
      audius.getArtistTracks!(id),
      list<AudiusPlaylist>('artistAlbums', { id }),
      list<AudiusUser>('related', { id }),
    ])
    const artist = results[0].status === 'fulfilled' ? results[0].value[0] : undefined
    if (!artist) throw new Error('Artist unavailable')
    return {
      artist: audiusArtist(artist),
      tracks: results[1].status === 'fulfilled' ? results[1].value : [],
      albums: results[2].status === 'fulfilled' ? results[2].value.map(album) : [],
      related: results[3].status === 'fulfilled' ? results[3].value.map(audiusArtist) : [],
    }
  },
  async getPlaylist(id) {
    const { album: collection, tracks } = await audius.getAlbum!(id)
    return {
      id: collection.id,
      title: collection.title,
      artworkUrl: collection.artworkUrl,
      sourceUrl: collection.sourceUrl,
      author: collection.artist?.name,
      tracks,
    }
  },
}
