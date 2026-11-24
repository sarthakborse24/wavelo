import type { AlbumRef, ArtistRef, MusicProvider, Track } from '@/types/music'
import { safeUrl } from '@/lib/format'
import { artwork, request, unique } from './shared'
interface JamendoTrack {
  id: string
  name: string
  artist_id: string
  artist_name: string
  album_id?: string
  album_name?: string
  duration: number
  image?: string
  album_image?: string
  audio?: string
  shareurl: string
  license_ccurl?: string
  releasedate?: string
  musicinfo?: { tags?: { genres?: string[] } }
}
interface JamendoArtist {
  id: string
  name: string
  image?: string
  website?: string
}
interface JamendoAlbum {
  id: string
  name: string
  image?: string
  artist_id: string
  artist_name: string
  releasedate?: string
  shareurl?: string
}
const album = (raw: JamendoAlbum): AlbumRef => ({
  id: 'jamendo:' + raw.id,
  title: raw.name,
  artist: { id: 'jamendo:' + raw.artist_id, name: raw.artist_name },
  artworkUrl: artwork(raw.image),
  sourceUrl: safeUrl(raw.shareurl),
  year: raw.releasedate?.slice(0, 4),
  kind: 'Album',
})
export function normalizeJamendo(raw: JamendoTrack): Track {
  const license = safeUrl(
    raw.license_ccurl?.replace(/^http:\/\/creativecommons\.org\//, 'https://creativecommons.org/'),
  )
  const audio =
    license && /^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//.test(license)
      ? safeUrl(raw.audio)
      : undefined
  const artist = {
    id: 'jamendo:' + raw.artist_id,
    name: raw.artist_name,
    sourceUrl: 'https://www.jamendo.com/artist/' + raw.artist_id,
  }
  return {
    id: 'jamendo:' + raw.id,
    provider: 'jamendo',
    title: raw.name,
    artists: [artist],
    durationMs: (raw.duration || 0) * 1000,
    artworkUrl: artwork(raw.image, raw.album_image),
    streamUrl: audio,
    playbackType: audio ? 'full' : 'none',
    sourceUrl: safeUrl(raw.shareurl) || 'https://www.jamendo.com/track/' + raw.id,
    license,
    genres: raw.musicinfo?.tags?.genres,
    album:
      raw.album_id && raw.album_name
        ? album({
            id: raw.album_id,
            name: raw.album_name,
            artist_id: raw.artist_id,
            artist_name: raw.artist_name,
            image: raw.album_image,
            releasedate: raw.releasedate,
          })
        : undefined,
  }
}
async function list<T>(
  action: string,
  params: Record<string, string | number> = {},
  signal?: AbortSignal,
) {
  return (await request<{ results: T[] }>('jamendo', action, params, signal)).results || []
}
export const jamendo: MusicProvider = {
  async search(q, { limit = 18, signal } = {}) {
    const tracks = (await list<JamendoTrack>('search', { q, limit }, signal)).map(normalizeJamendo)
    return {
      tracks,
      artists: unique(tracks.flatMap((t) => t.artists)),
      albums: unique(tracks.flatMap((t) => (t.album ? [t.album] : []))),
    }
  },
  async getTrending() {
    return (await list<JamendoTrack>('trending', { limit: 18 }))
      .map(normalizeJamendo)
      .filter((t) => t.streamUrl)
  },
  async getTrack(id) {
    const [raw] = await list<JamendoTrack>('track', { id })
    if (!raw) throw new Error('Track unavailable')
    return normalizeJamendo(raw)
  },
  async getAlbum(id) {
    const [albums, tracks] = await Promise.all([
      list<JamendoAlbum>('album', { id }),
      list<JamendoTrack>('albumTracks', { id }),
    ])
    if (!albums[0]) throw new Error('Album unavailable')
    return { album: album(albums[0]), tracks: tracks.map(normalizeJamendo) }
  },
  async getArtistTracks(id) {
    return (await list<JamendoTrack>('artistTracks', { id })).map(normalizeJamendo)
  },
  async getArtist(id) {
    const [[raw], tracks, albums] = await Promise.all([
      list<JamendoArtist>('artist', { id }),
      jamendo.getArtistTracks!(id),
      list<JamendoAlbum>('artistAlbums', { id }),
    ])
    if (!raw) throw new Error('Artist unavailable')
    const artist: ArtistRef = {
      id: 'jamendo:' + raw.id,
      name: raw.name,
      artworkUrl: artwork(raw.image),
      sourceUrl: 'https://www.jamendo.com/artist/' + raw.id,
    }
    return { artist, tracks, albums: albums.map(album), related: [] }
  },
}
