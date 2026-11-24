import { useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useQueryClient } from '@tanstack/react-query'
import { useInView } from 'framer-motion'
import {
  AudioLines,
  ExternalLink,
  Heart,
  ListEnd,
  ListPlus,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Artwork, Badge, Button, Dropdown, EmptyState, IconButton, Modal } from '@/components/ui'
import { artistOptions, albumOptions } from '@/services/catalog'
import { useLibrary, useQueueActions } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'
import { usePlayer } from '@/stores/player'
import {
  artistNames,
  canPlay,
  providerName,
  type AlbumRef,
  type ArtistRef,
  type PlaylistRef,
  type Track,
} from '@/types/music'
import { coverFallback, safeUrl, timestamp } from '@/lib/format'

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
            fallback={coverFallback(to)}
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
export function TrackRow({
  track,
  index,
  collection,
  remove,
  dragHandle,
}: {
  track: Track
  index: number
  collection: Track[]
  remove?: () => void
  dragHandle?: ReactNode
}) {
  const library = useLibrary()
  const queue = useQueueActions()
  const [add, setAdd] = useState(false)
  const notify = useUi.getState().notify
  const active = usePlayer((s) => s.track?.id === track.id && s.playing)
  const liked = library.data.likes.some((t) => t.id === track.id)
  const playable = canPlay(track)
  return (
    <div className={'track-row ' + (active ? 'track-active' : '')} role="listitem">
      {dragHandle && <span className="drag-handle">{dragHandle}</span>}
      {playable ? (
        <button
          type="button"
          className="row-play"
          aria-label={(active ? 'Pause ' : 'Play ') + track.title}
          onClick={() => playTrack(track, collection)}
        >
          {active ? (
            <AudioLines size={16} />
          ) : (
            <>
              <span>{index + 1}</span>
              <Play size={14} fill="currentColor" />
            </>
          )}
        </button>
      ) : (
        <span className="track-index">{index + 1}</span>
      )}
      <div className="track-identity">
        <Artwork src={track.artworkUrl.sm} />
        <span>
          <Link to={'/track/' + track.id} className="track-name" title={track.title}>
            {track.title}
          </Link>
          <small>
            {track.artists.map((a, i) => (
              <span key={a.id}>
                {i > 0 ? ', ' : ''}
                <Link to={'/artist/' + a.id}>{a.name}</Link>
              </span>
            ))}
          </small>
        </span>
      </div>
      <span className="track-album">
        {track.album && <Link to={'/album/' + track.album.id}>{track.album.title}</Link>}
      </span>
      <span className="track-tag">
        <SourceBadge track={track} />
      </span>
      <span className="track-duration">
        {track.durationMs > 0 ? timestamp(track.durationMs / 1000) : '—'}
      </span>
      <IconButton
        label={(liked ? 'Unlike ' : 'Like ') + track.title}
        aria-pressed={liked}
        className={liked ? 'active-control' : ''}
        onClick={() => library.toggleLike(track)}
      >
        <Heart size={16} fill={liked ? 'currentColor' : 'none'} />
      </IconButton>
      <Dropdown
        label={'Actions for ' + track.title}
        trigger={
          <span className="button button-icon">
            <MoreHorizontal size={18} />
          </span>
        }
      >
        {playable && (
          <>
            <button onClick={() => queue.next(track)}>
              <ListPlus size={16} /> Play next
            </button>
            <button onClick={() => queue.append(track)}>
              <ListEnd size={16} /> Add to queue
            </button>
          </>
        )}
        <button
          onClick={() => {
            if (library.user) setAdd(true)
            else library.signIn()
          }}
        >
          <Plus size={16} /> Add to playlist
        </button>
        {remove && <button onClick={remove}>Remove from playlist</button>}
        {track.sourceUrl && (
          <a href={track.sourceUrl} target="_blank" rel="noreferrer">
            <ExternalLink size={15} />{' '}
            {track.promotionalPreview ? 'Preview on Apple' : 'Open in ' + providerName[track.provider]}
          </a>
        )}
      </Dropdown>
      {add && (
        <Modal title="Add to playlist" onClose={() => setAdd(false)}>
          {library.data.playlists.length ? (
            library.data.playlists.map((p) => (
              <Button
                key={p.id}
                variant="secondary"
                onClick={() => {
                  library.changeTrack(p.id, track, true)
                  setAdd(false)
                }}
              >
                {p.name}
              </Button>
            ))
          ) : (
            <>
              <p>Create a playlist to begin saving tracks.</p>
              <Button
                onClick={() => {
                  setAdd(false)
                  useUi.getState().showModal('create')
                  notify('Create your first playlist.')
                }}
              >
                Create playlist
              </Button>
            </>
          )}
        </Modal>
      )}
    </div>
  )
}
export function TrackList({ tracks }: { tracks: Track[] }) {
  const ref = useRef<HTMLDivElement>(null)
  const virtual = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => ref.current,
    estimateSize: () => 59,
    overscan: 8,
  })
  if (!tracks.length) return <EmptyState title="No tracks to show" />
  if (tracks.length < 60)
    return (
      <div className="track-list" role="list">
        {tracks.map((track, index) => (
          <TrackRow key={track.id + ':' + index} track={track} index={index} collection={tracks} />
        ))}
      </div>
    )
  return (
    <div ref={ref} style={{ maxHeight: 590, overflow: 'auto' }}>
      <div
        className="track-list"
        role="list"
        style={{ height: virtual.getTotalSize(), position: 'relative' }}
      >
        {virtual.getVirtualItems().map((item) => (
          <div
            key={item.key}
            style={{ position: 'absolute', width: '100%', height: item.size, top: item.start }}
          >
            <TrackRow track={tracks[item.index]} index={item.index} collection={tracks} />
          </div>
        ))}
      </div>
    </div>
  )
}
