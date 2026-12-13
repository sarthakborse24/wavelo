import { queryOptions, useQueries } from '@tanstack/react-query'
import { audius, audiusSearch, normalizeAudius, type AudiusTrack } from './providers/audius'
import { jamendo } from './providers/jamendo'
import { itunes } from './providers/itunes'
import { musicbrainz } from './providers/musicbrainz'
import { parseId, unique } from './providers/shared'
import type { MusicProvider, Provider, SearchResults, Track } from '@/types/music'
import snapshot from './trending.json'

export const catalog: Record<Provider, MusicProvider> = { audius, jamendo, itunes, musicbrainz }
export const featuredTracks = (snapshot as AudiusTrack[]).map(normalizeAudius)
export const genres = [
  { name: 'Electronic', color: '#5937a5', art: '/art/night-drive.jpg' },
  { name: 'Hip-Hop', color: '#963357', art: '/art/after-hours.jpg' },
  { name: 'Jazz', color: '#9a492c', art: '/art/golden-hour.jpg' },
  { name: 'Ambient', color: '#1c6d78', art: '/art/clear-skies.jpg' },
  { name: 'House', color: '#6043b4', art: '/art/night-drive.jpg' },
  { name: 'Indie', color: '#1d745d', art: '/art/clear-skies.jpg' },
  { name: 'Soul', color: '#9b3c53', art: '/art/golden-hour.jpg' },
  { name: 'Drum & Bass', color: '#353c9b', art: '/art/after-hours.jpg' },
  { name: 'Rock', color: '#8c3950', art: '/art/golden-hour.jpg' },
  { name: 'Classical', color: '#365380', art: '/art/clear-skies.jpg' },
  { name: 'Funk', color: '#8b5429', art: '/art/after-hours.jpg' },
  { name: 'Pop', color: '#813572', art: '/art/night-drive.jpg' },
]
export const mixes = [
  {
    id: 'after-hours',
    title: 'After Hours',
    description: 'Bass-heavy finds for the last train home.',
    art: '/art/after-hours.jpg',
    genre: 'Bass',
    tracks: [featuredTracks[1], featuredTracks[4], featuredTracks[0]],
  },
  {
    id: 'clear-skies',
    title: 'Clear Skies',
    description: 'A little room to breathe.',
    art: '/art/clear-skies.jpg',
    genre: 'Ambient',
    tracks: [featuredTracks[3], featuredTracks[5], featuredTracks[2]],
  },
  {
    id: 'golden-hour',
    title: 'Golden Hour',
    description: 'Sun-warmed grooves for the end of the day.',
    art: '/art/golden-hour.jpg',
    genre: 'Electronic',
    tracks: [featuredTracks[5], featuredTracks[2], featuredTracks[3]],
  },
  {
    id: 'night-drive',
    title: 'Night Drive',
    description: 'Electronic energy for roads after dark.',
    art: '/art/night-drive.jpg',
    genre: 'Electronic',
    tracks: [featuredTracks[3], featuredTracks[0], featuredTracks[4]],
  },
].map((mix) => ({ ...mix, tracks: mix.tracks.filter(Boolean) }))
const norm = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
const priority = { none: 0, preview: 1, full: 2 }
export function mergeTracks(tracks: Track[]) {
  const results = new Map<string, Track>()
  for (const track of tracks) {
    const artist = norm(track.artists[0]?.name || '')
    const key = artist ? norm(track.title) + '|' + artist : track.id
    const existing = results.get(key)
    if (!existing || priority[track.playbackType] > priority[existing.playbackType])
      results.set(key, track)
  }
  return [...results.values()]
}
function seedSearch(query: string): SearchResults {
  const text = norm(query)
  const tracks = featuredTracks.filter((t) =>
    norm([t.title, ...t.artists.map((a) => a.name), ...(t.genres || [])].join(' ')).includes(text),
  )
  return {
    tracks,
    artists: unique(tracks.flatMap((t) => t.artists)),
    albums: unique(tracks.flatMap((t) => (t.album ? [t.album] : []))),
    playlists: mixes
      .filter((m) => norm(m.title + ' ' + m.genre).includes(text))
      .map((m) => ({
        id: 'mix:' + m.id,
        title: m.title,
        description: m.description,
        artworkUrl: { sm: m.art, md: m.art, lg: m.art },
      })),
  }
}
export async function searchCatalog(
  q: string,
  signal?: AbortSignal,
): Promise<SearchResults & { partial: boolean }> {
  const responses = await Promise.allSettled(
    Object.values(catalog).map((provider) => provider.search(q, { signal })),
  )
  const available = responses.flatMap((res) => (res.status === 'fulfilled' ? [res.value] : []))
  return { ...mergeResults(q, available), partial: available.length < responses.length }
}
function mergeResults(q: string, available: Partial<SearchResults>[]): SearchResults {
  const results = [seedSearch(q), ...available]
  return {
    tracks: mergeTracks(results.flatMap((r) => r.tracks || [])),
    artists: unique(results.flatMap((r) => r.artists || [])),
    albums: unique(results.flatMap((r) => r.albums || [])),
    playlists: unique(results.flatMap((r) => r.playlists || [])),
  }
}
const staleTime = 600000
const searchSources = {
  'audius-artists': audiusSearch.artists,
  'audius-tracks': audiusSearch.tracks,
  'audius-collections': audiusSearch.collections,
  jamendo: jamendo.search,
  itunes: itunes.search,
  musicbrainz: musicbrainz.search,
}
const sharedSources = ['jamendo', 'itunes', 'musicbrainz'] as const
export const catalogSearchTabs = ['All', 'Songs', 'Artists', 'Albums', 'Playlists'] as const
type SearchTab = (typeof catalogSearchTabs)[number]
const searchByTab = {
  All: {
    result: null,
    sources: ['audius-artists', 'audius-tracks', 'audius-collections', ...sharedSources],
  },
  Songs: { result: 'tracks', sources: ['audius-tracks', ...sharedSources] },
  Artists: { result: 'artists', sources: ['audius-artists', 'audius-tracks', ...sharedSources] },
  Albums: { result: 'albums', sources: ['audius-collections', ...sharedSources] },
  Playlists: { result: 'playlists', sources: ['audius-collections'] },
} satisfies Record<
  SearchTab,
  { result: keyof SearchResults | null; sources: (keyof typeof searchSources)[] }
>

export function useCatalogSearch(q: string, tab: SearchTab) {
  const { result, sources } = searchByTab[tab]
  const queries = useQueries({
    queries: sources.map((source) => ({
      queryKey: ['catalog-search', source, q],
      queryFn: ({ signal }: { signal: AbortSignal }): Promise<Partial<SearchResults>> =>
        searchSources[source](q, { signal }),
      enabled: q.trim().length >= 2,
      staleTime,
      retry: 0,
    })),
  })
  const available = queries.flatMap((query) => (query.data ? [query.data] : []))
  const results = mergeResults(q, available)
  const hasResults = result
    ? results[result].length > 0
    : Object.values(results).some((items) => items.length)
  const failures = queries.filter((query) => query.isError)
  return {
    data: { ...results, partial: failures.length > 0 },
    hasResults,
    isPending: !hasResults && queries.some((query) => query.isFetching),
    refetch: () => Promise.all(failures.map((query) => query.refetch())),
  }
}
export const searchOptions = (q: string) =>
  queryOptions({
    queryKey: ['search', q],
    queryFn: ({ signal }) => searchCatalog(q, signal),
    enabled: q.trim().length >= 2,
    staleTime,
  })
export const trendingOptions = queryOptions({
  queryKey: ['trending'],
  queryFn: async () => {
    const tracks = await audius.getTrending!()
    return tracks.length ? tracks : featuredTracks
  },
  placeholderData: featuredTracks,
  staleTime,
})
export const freshOptions = queryOptions({
  queryKey: ['fresh'],
  queryFn: () => jamendo.getTrending!(),
  retry: 0,
  staleTime,
})
export const appleOptions = queryOptions({
  queryKey: ['apple-discover'],
  queryFn: async () => (await itunes.search('indie pop', { limit: 12 })).tracks || [],
  retry: 0,
  staleTime,
})
export const trackOptions = (id: string) =>
  queryOptions({
    queryKey: ['track', id],
    queryFn: async () => {
      const { provider, externalId } = parseId(id)
      if (!catalog[provider]) throw new Error('Track unavailable')
      return await catalog[provider].getTrack(externalId).catch((error) => {
        const track = featuredTracks.find((t) => t.id === id)
        if (track) return track
        throw error
      })
    },
    staleTime,
  })
export const albumOptions = (id: string) =>
  queryOptions({
    queryKey: ['album', id],
    queryFn: () => {
      const { provider, externalId } = parseId(id)
      if (!catalog[provider]?.getAlbum) throw new Error('Album unavailable')
      return catalog[provider].getAlbum!(externalId)
    },
    staleTime,
  })
export const artistOptions = (id: string) =>
  queryOptions({
    queryKey: ['artist', id],
    queryFn: async () => {
      const { provider, externalId } = parseId(id)
      if (!catalog[provider]?.getArtist) throw new Error('Artist unavailable')
      return await catalog[provider].getArtist!(externalId).catch((error) => {
        const tracks = featuredTracks.filter((t) => t.artists.some((a) => a.id === id))
        if (!tracks.length) throw error
        return {
          artist: tracks[0].artists[0],
          tracks,
          albums: unique(tracks.flatMap((t) => (t.album ? [t.album] : []))),
          related: unique(featuredTracks.flatMap((t) => t.artists)).filter((a) => a.id !== id),
        }
      })
    },
    staleTime,
  })
export const playlistOptions = (id: string) =>
  queryOptions({
    queryKey: ['provider-playlist', id],
    queryFn: () => {
      const { provider, externalId } = parseId(id)
      if (!catalog[provider]?.getPlaylist) throw new Error('Playlist unavailable')
      return catalog[provider].getPlaylist!(externalId)
    },
    staleTime,
  })
