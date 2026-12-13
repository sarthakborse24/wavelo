import { useRef, useState, type ReactNode } from 'react'
import { useVirtualizer } from '@tanstack/react-virtual'
import {
  AudioLines,
  ExternalLink,
  Heart,
  ListEnd,
  ListPlus,
  MoreHorizontal,
  Play,
  Plus,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Artwork, Button, Dropdown, EmptyState, IconButton, Modal, Skeleton } from '@/components/ui'
import { playTrack, SourceBadge } from '@/components/cards/MusicCards'
import { useLibrary, useLibraryData, useQueueActions } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'
import { usePlayer } from '@/stores/player'
import { canPlay, providerName, type Track } from '@/types/music'
import { timestamp } from '@/lib/format'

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
  const { data: likes } = useLibraryData('likes')
  const playlists = useLibraryData('playlists', add)
  const notify = useUi.getState().notify
  const active = usePlayer((s) => s.track?.id === track.id && s.playing)
  const liked = Boolean(likes?.some((t) => t.id === track.id))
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
      {add && library.user && (
        <Modal title="Add to playlist" onClose={() => setAdd(false)}>
          {playlists.isPending ? (
            <Skeleton className="h-12" />
          ) : playlists.isError ? (
            <Button onClick={() => void playlists.refetch()}>Retry loading playlists</Button>
          ) : playlists.data.length ? (
            playlists.data.map((p) => (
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
export default function TrackList({ tracks }: { tracks: Track[] }) {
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
