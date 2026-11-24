import type { AlbumRef, ArtistRef, MusicProvider, Track } from '@/types/music'
import { artwork, request, unique } from './shared'
interface MbArtist {
  id: string
  name: string
  disambiguation?: string
}
interface MbRelease {
  id: string
  title: string
  date?: string
  'first-release-date'?: string
  'primary-type'?: string
  'artist-credit'?: Credit[]
  media?: { tracks?: { recording: MbRecording; title: string; length?: number }[] }[]
}
type Credit = { artist: MbArtist }
interface MbRecording {
  id: string
  title: string
  length?: number
  'artist-credit'?: Credit[]
  releases?: MbRelease[]
  genres?: { name: string }[]
}
const artist = (raw: MbArtist): ArtistRef => ({
  id: 'musicbrainz:' + raw.id,
  name: raw.name,
  description: raw.disambiguation,
  sourceUrl: 'https://musicbrainz.org/artist/' + raw.id,
})
const release = (raw: MbRelease, group = false): AlbumRef => ({
  id: 'musicbrainz:' + (group ? 'group.' : '') + raw.id,
  title: raw.title,
  artist: raw['artist-credit']?.map((entry) => artist(entry.artist))[0],
  artworkUrl: artwork(
    'https://coverartarchive.org/' + (group ? 'release-group' : 'release') + '/' + raw.id + '/front-250',
    'https://coverartarchive.org/' + (group ? 'release-group' : 'release') + '/' + raw.id + '/front-500',
  ),
  sourceUrl: 'https://musicbrainz.org/' + (group ? 'release-group' : 'release') + '/' + raw.id,
  year: (raw.date || raw['first-release-date'])?.slice(0, 4),
  kind: raw['primary-type'],
})
export function normalizeMusicBrainz(raw: MbRecording): Track {
  const album = raw.releases?.[0] ? release(raw.releases[0]) : undefined
  return {
    id: 'musicbrainz:' + raw.id,
    provider: 'musicbrainz',
    title: raw.title,
    artists: raw['artist-credit']?.map((entry) => artist(entry.artist)) || [],
    album,
    durationMs: raw.length || 0,
    artworkUrl: album?.artworkUrl || artwork(),
    playbackType: 'none',
    sourceUrl: 'https://musicbrainz.org/recording/' + raw.id,
    genres: raw.genres?.map((g) => g.name),
  }
}
const call = <T>(action: string, params: Record<string, string | number>, signal?: AbortSignal) =>
  request<T>('musicbrainz', action, params, signal)
export const musicbrainz: MusicProvider = {
  async search(q, { limit = 12, signal } = {}) {
    const data = await call<{ recordings?: MbRecording[] }>('search', { q, limit }, signal)
    const tracks = (data.recordings || []).map(normalizeMusicBrainz)
    return {
      tracks,
      artists: unique(tracks.flatMap((t) => t.artists)),
      albums: unique(tracks.flatMap((t) => (t.album ? [t.album] : []))),
    }
  },
  async getTrack(id) {
    return normalizeMusicBrainz(await call<MbRecording>('track', { id }))
  },
  async getAlbum(id) {
    const group = id.startsWith('group.')
    const actualId = group ? id.slice(6) : id
    if (group) {
      const raw = await call<MbRelease & { releases?: MbRelease[] }>('group', { id: actualId })
      const first = raw.releases?.[0]
      return {
        album: release(raw, true),
        tracks: first ? (await musicbrainz.getAlbum!(first.id)).tracks : [],
      }
    }
    const raw = await call<MbRelease>('album', { id })
    return {
      album: release(raw),
      tracks: (raw.media || []).flatMap((m) =>
        (m.tracks || []).map((t) =>
          normalizeMusicBrainz({ ...t.recording, title: t.title, length: t.length, releases: [raw] }),
        ),
      ),
    }
  },
  async getArtist(id) {
    const raw = await call<MbArtist & { 'release-groups'?: MbRelease[] }>('artist', { id })
    const data = await call<{ recordings?: MbRecording[] }>('artistTracks', { id })
    return {
      artist: artist(raw),
      tracks: (data.recordings || []).map(normalizeMusicBrainz),
      albums: (raw['release-groups'] || []).map((r) => release(r, true)),
      related: [],
    }
  },
}
