import { useRef, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useInView } from 'framer-motion'
import { Pause, Play } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Artwork, Badge, IconButton } from '@/components/ui'
import { artistOptions, albumOptions } from '@/services/catalog'
import { usePlayer } from '@/stores/player'
import {
  artistNames,
  canPlay,
  type AlbumRef,
  type ArtistRef,
  type PlaylistRef,
  type Track,
} from '@/types/music'
import { coverFallback, safeUrl } from '@/lib/format'

export function playTrack(track: Track, collection: Track[] = [track]) {
  const p = usePlayer.getState()
  if (!canPlay(track)) return
  if (p.track?.id === track.id) p.toggle()
  else {
    const index = collection.findIndex((item) => item.id === track.id)
    if (index >= 0) p.playTracks(collection, index)
    else p.playTracks([track])
  }
}
export function SourceBadge({ track }: { track: Track }) {
  return (
    <Badge tone={track.playbackType}>
      {track.playbackType === 'full'
        ? 'Full'
        : track.playbackType === 'preview'
          ? 'Preview'
          : 'Metadata'}
    </Badge>
  )
}
function MediaCard({
  title,
  subtitle,
  art,
  to,
  onPlay,
  active = false,
  round = false,
  badge,
  prefetch,
}: {
  title: string
  subtitle?: string
  art?: string
  to: string
  onPlay?: () => void
  active?: boolean
  round?: boolean
  badge?: ReactNode
  prefetch?: () => void
}) {
  const card = useRef<HTMLElement>(null)
  const nearViewport = useInView(card, { once: true, margin: '160px' })
  return (
    <article
      ref={card}
      className={'media-card ' + (round ? 'artist-card' : '')}
      onMouseEnter={prefetch}
      onFocus={prefetch}
    >
      <div className="card-art-wrap">
        <Link to={to} aria-label={'View ' + title}>
          <Artwork
            src={nearViewport ? safeUrl(art) : undefined}
            fallback={nearViewport ? coverFallback(to) : undefined}
            className="card-art"
          />
        </Link>
        {badge && <span className="card-badge">{badge}</span>}
        {onPlay && (
          <IconButton
            className={'card-play ' + (active ? 'card-play-active' : '')}
            label={(active ? 'Pause ' : 'Play ') + title}
            onClick={onPlay}
          >
            {active ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </IconButton>
        )}
      </div>
      <Link className="card-name" to={to} title={title}>
        {title}
      </Link>
      {subtitle && (
        <p className="card-subtitle" title={subtitle}>
          {subtitle}
        </p>
      )}
    </article>
  )
}
export function TrackCard({ track, collection }: { track: Track; collection?: Track[] }) {
  const active = usePlayer((s) => s.playing && s.track?.id === track.id)
  return (
    <MediaCard
      title={track.title}
      subtitle={artistNames(track)}
      art={track.artworkUrl.md}
      to={'/track/' + track.id}
      onPlay={canPlay(track) ? () => playTrack(track, collection) : undefined}
      active={active}
      badge={<SourceBadge track={track} />}
    />
  )
}
export function ArtistCard({ artist }: { artist: ArtistRef }) {
  const client = useQueryClient()
  return (
    <MediaCard
      title={artist.name}
      subtitle="Artist"
      art={artist.artworkUrl?.md}
      to={'/artist/' + artist.id}
      round
      prefetch={() => void client.prefetchQuery(artistOptions(artist.id))}
    />
  )
}
export function AlbumCard({ album }: { album: AlbumRef }) {
  const client = useQueryClient()
  return (
    <MediaCard
      title={album.title}
      subtitle={[album.year, album.artist?.name].filter(Boolean).join(' · ')}
      art={album.artworkUrl?.md}
      to={'/album/' + album.id}
      prefetch={() => void client.prefetchQuery(albumOptions(album.id))}
    />
  )
}
export function PlaylistCard({ playlist }: { playlist: PlaylistRef }) {
  return (
    <MediaCard
      title={playlist.title}
      subtitle={playlist.description || playlist.author || 'Playlist'}
      art={playlist.artworkUrl?.md}
      to={'/playlist/' + playlist.id}
      onPlay={
        playlist.tracks?.some(canPlay)
          ? () => {
              const list = playlist.tracks!.filter(canPlay)
              usePlayer.getState().playTracks(list)
            }
          : undefined
      }
    />
  )
}
