export const providers = ['audius', 'jamendo', 'itunes', 'musicbrainz'] as const
export type Provider = (typeof providers)[number]
export type ArtworkUrls = { sm: string; md: string; lg: string }
export interface ArtistRef {
  id: string
  name: string
  artworkUrl?: ArtworkUrls
  sourceUrl?: string
  description?: string
  followers?: number
  banner?: string
}
export interface AlbumRef {
  id: string
  title: string
  artist?: ArtistRef
  artworkUrl?: ArtworkUrls
  sourceUrl?: string
  year?: string
  kind?: string
}
export interface PlaylistRef {
  id: string
  title: string
  artworkUrl?: ArtworkUrls
  sourceUrl?: string
  description?: string
  tracks?: Track[]
  author?: string
}
export interface Track {
  id: string
  provider: Provider
  title: string
  artists: ArtistRef[]
  album?: AlbumRef
  durationMs: number
  artworkUrl: ArtworkUrls
  streamUrl?: string
  playbackType: 'full' | 'preview' | 'none'
  explicit?: boolean
  genres?: string[]
  license?: string
  sourceUrl: string
  promotionalPreview?: boolean
}
export interface SearchResults {
  tracks: Track[]
  artists: ArtistRef[]
  albums: AlbumRef[]
  playlists: PlaylistRef[]
}
export interface AlbumDetail {
  album: AlbumRef
  tracks: Track[]
}
export interface ArtistDetail {
  artist: ArtistRef
  tracks: Track[]
  albums: AlbumRef[]
  related: ArtistRef[]
}
export interface SearchOptions {
  limit?: number
  signal?: AbortSignal
}
export interface MusicProvider {
  search(q: string, options?: SearchOptions): Promise<Partial<SearchResults>>
  getTrending?(): Promise<Track[]>
  getTrack(id: string): Promise<Track>
  getAlbum?(id: string): Promise<AlbumDetail>
  getArtist?(id: string): Promise<ArtistDetail>
  getArtistTracks?(id: string): Promise<Track[]>
  getPlaylist?(id: string): Promise<PlaylistRef>
}
export const artistNames = (track: Track) => track.artists.map((artist) => artist.name).join(', ')
export const canPlay = (track: Track) => Boolean(track.streamUrl && track.playbackType !== 'none')
export const providerName: Record<Provider, string> = {
  audius: 'Audius',
  jamendo: 'Jamendo',
  itunes: 'Apple',
  musicbrainz: 'MusicBrainz',
}
