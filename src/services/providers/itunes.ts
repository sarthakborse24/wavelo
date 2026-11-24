import type { AlbumRef, ArtistRef, MusicProvider, Track } from '@/types/music'
import { safeUrl } from '@/lib/format'
import { artwork, request, unique } from './shared'
interface AppleItem {
  trackId?: number
  trackName?: string
  artistId?: number
  artistName?: string
  artistViewUrl?: string
  collectionId?: number
  collectionName?: string
  collectionViewUrl?: string
  trackViewUrl?: string
  previewUrl?: string
  trackTimeMillis?: number
  primaryGenreName?: string
  trackExplicitness?: string
  releaseDate?: string
  wrapperType: string
}
const artist = (item: AppleItem): ArtistRef => ({
  id: 'itunes:' + item.artistId,
  name: item.artistName || 'Unknown artist',
  sourceUrl: safeUrl(item.artistViewUrl),
})
const album = (item: AppleItem): AlbumRef => ({
  id: 'itunes:' + item.collectionId,
  title: item.collectionName || 'Release',
  artist: artist(item),
  sourceUrl: safeUrl(item.collectionViewUrl),
  year: item.releaseDate?.slice(0, 4),
  kind: 'Album',
})
/** Apple clips are promotional. Keep their playback inside Apple's destination. */
export function normalizeItunes(item: AppleItem): Track {
  return {
    id: 'itunes:' + item.trackId,
    provider: 'itunes',
    title: item.trackName || 'Untitled',
    artists: [artist(item)],
    album: item.collectionId ? album(item) : undefined,
    durationMs: item.trackTimeMillis || 0,
    artworkUrl: artwork(),
    playbackType: item.previewUrl ? 'preview' : 'none',
    promotionalPreview: Boolean(item.previewUrl),
    sourceUrl:
      safeUrl(item.trackViewUrl) || safeUrl(item.collectionViewUrl) || 'https://music.apple.com/',
    genres: item.primaryGenreName ? [item.primaryGenreName] : [],
    explicit: item.trackExplicitness === 'explicit',
  }
}
async function items(action: string, params: Record<string, string | number>, signal?: AbortSignal) {
  return (await request<{ results: AppleItem[] }>('itunes', action, params, signal)).results || []
}
export const itunes: MusicProvider = {
  async search(q, { limit = 18, signal } = {}) {
    const rows = await items('search', { q, limit }, signal)
    return {
      tracks: rows.filter((r) => r.trackId).map(normalizeItunes),
      artists: unique(rows.filter((r) => r.artistId).map(artist)),
      albums: unique(rows.filter((r) => r.collectionId).map(album)),
    }
  },
  async getTrack(id) {
    const raw = (await items('track', { id })).find((r) => r.trackId)
    if (!raw) throw new Error('Track unavailable')
    return normalizeItunes(raw)
  },
  async getAlbum(id) {
    const rows = await items('album', { id })
    const raw = rows.find((r) => r.wrapperType === 'collection') || rows[0]
    if (!raw) throw new Error('Album unavailable')
    return { album: album(raw), tracks: rows.filter((r) => r.trackId).map(normalizeItunes) }
  },
  async getArtist(id) {
    const rows = await items('artist', { id })
    const raw = rows[0]
    if (!raw) throw new Error('Artist unavailable')
    const tracks = (await items('search', { q: raw.artistName || '', limit: 24 }))
      .filter((r) => r.trackId && String(r.artistId) === id)
      .map(normalizeItunes)
    return {
      artist: artist(raw),
      tracks,
      albums: unique(rows.filter((r) => r.collectionId).map(album)),
      related: [],
    }
  },
}
