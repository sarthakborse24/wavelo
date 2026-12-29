import { useState, type FormEvent } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useQuery } from '@tanstack/react-query'
import { GripVertical, Link2, ListPlus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useNavigate, useParams } from 'react-router-dom'
import { Artwork, Button, EmptyState, IconButton, Modal, Shelf } from '@/components/ui'
import TrackList, { TrackRow } from '@/components/cards/TrackList'
import { HorizontalAd } from '@/components/HorizontalAd'
import { DetailError, DetailHeader, DetailLoading, PlayActions } from '@/features/catalog/Detail'
import { clean, safeUrl } from '@/lib/format'
import { featuredTracks, mixes, playlistOptions, searchOptions } from '@/services/catalog'
import { check, database } from '@/services/supabase/client'
import { uploadImage, type PlaylistDetail } from '@/services/supabase/library'
import { useLibrary, usePlaylist } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'
import type { Track } from '@/types/music'

function SortableTrack({
  track,
  index,
  tracks,
  remove,
}: {
  track: Track
  index: number
  tracks: Track[]
  remove: () => void
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } =
    useSortable({ id: track.id })
  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        position: 'relative',
        zIndex: isDragging ? 2 : undefined,
      }}
    >
      <TrackRow
        track={track}
        index={index}
        collection={tracks}
        remove={remove}
        dragHandle={
          <button
            className="button button-icon"
            aria-label={'Reorder ' + track.title}
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
          >
            <GripVertical size={16} />
          </button>
        }
      />
    </div>
  )
}
function EditPlaylist({
  playlist,
  onClose,
  onSaved,
}: {
  playlist: PlaylistDetail
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(playlist.name),
    [description, setDescription] = useState(playlist.description),
    [isPublic, setPublic] = useState(playlist.is_public),
    [image, setImage] = useState<File>()
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!clean(name, 100)) {
      setError('Enter a playlist name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const cover = image
        ? await uploadImage('playlist-covers', playlist.owner_id, image, playlist.id)
        : playlist.cover_url
      check(
        (
          await database()
            .from('playlists')
            .update({
              name: clean(name, 100),
              description: clean(description, 500),
              is_public: isPublic,
              cover_url: cover,
            })
            .eq('id', playlist.id)
            .eq('owner_id', playlist.owner_id)
        ).error,
      )
      onSaved()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save the playlist.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title="Edit playlist"
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <form className="form-stack" onSubmit={(e) => void save(e)}>
        <label className="field">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
        </label>
        <label className="field">
          Description
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
          />
        </label>
        <label className="field">
          Cover image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setImage(e.target.files?.[0])}
          />
        </label>
        <label className="inline-row">
          <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} />{' '}
          Public playlist
        </label>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save changes'}
        </Button>
      </form>
    </Modal>
  )
}
export function CreatePlaylist() {
  const show = useUi((s) => s.modal === 'create')
  const library = useLibrary()
  const navigate = useNavigate()
  const [name, setName] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  function close() {
    useUi.getState().showModal(null)
    setName('')
    setError('')
  }
  if (!show) return null
  async function save(e: FormEvent) {
    e.preventDefault()
    if (!clean(name, 100)) {
      setError('Enter a playlist name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const playlist = await library.createPlaylist(name)
      close()
      if (playlist) navigate('/playlist/' + playlist.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the playlist.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title="Create playlist"
      onClose={() => {
        if (!busy) close()
      }}
    >
      <form className="form-stack" onSubmit={(e) => void save(e)}>
        <label className="field">
          Playlist name
          <input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </label>
        {error && (
          <p role="alert" className="error-text">
            {error}
          </p>
        )}
        <Button disabled={busy} type="submit">
          <ListPlus size={17} />
          {busy ? 'Creating…' : 'Create playlist'}
        </Button>
      </form>
    </Modal>
  )
}
export default function PlaylistPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const library = useLibrary()
  const cloud = /^[a-f0-9-]{36}$/i.test(id)
  const external = id.startsWith('audius:')
  const mix = mixes.find((m) => 'mix:' + m.id === id)
  const saved = usePlaylist(id, cloud)
  const partner = useQuery({ ...playlistOptions(id), enabled: external, retry: 0 })
  const [mode, setMode] = useState<'edit' | 'delete' | null>(null)
  const [working, setWorking] = useState(false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const playlist = cloud ? saved.data : undefined
  const owns = Boolean(playlist && playlist.owner_id === library.user)
  const tracks = playlist?.tracks || mix?.tracks || partner.data?.tracks || []
  const preferred = tracks[0]?.genres?.[0] || 'Electronic'
  const recommendation = useQuery({ ...searchOptions(preferred), enabled: owns })
  const recommendations = (recommendation.data?.tracks || featuredTracks)
    .filter((t) => !tracks.some((old) => old.id === t.id))
    .slice(0, 5)
  const notify = useUi.getState().notify
  const art = safeUrl(playlist?.cover_url || mix?.art || partner.data?.artworkUrl?.lg)
  const collage = !art && tracks.some((t) => t.artworkUrl.sm)
  const title = playlist?.name || mix?.title || partner.data?.title
  const description = playlist?.description || mix?.description || partner.data?.description
  if ((cloud && saved.isPending) || (external && partner.isPending)) return <DetailLoading />
  if (!title)
    return (
      <DetailError
        onRetry={() => {
          if (cloud) void saved.refetch()
          if (external) void partner.refetch()
        }}
      />
    )
  const shareable = Boolean(mix || external || playlist?.is_public)
  async function share() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      notify('Playlist link copied.')
    } catch {
      notify('Copy the playlist link from the address bar.')
    }
  }
  function reorder(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    void library.reorder(
      id,
      arrayMove(
        tracks,
        tracks.findIndex((t) => t.id === active.id),
        tracks.findIndex((t) => t.id === over.id),
      ),
    )
  }
  async function destroy() {
    setWorking(true)
    try {
      check(
        (await database().from('playlists').delete().eq('id', id).eq('owner_id', library.user!)).error,
      )
      void library.refresh('playlists')
      navigate('/library')
      notify('Playlist deleted.')
    } catch {
      notify('Could not delete the playlist.')
    } finally {
      setWorking(false)
    }
  }
  return (
    <>
      <div className={collage ? 'playlist-collage-wrap' : ''}>
        <DetailHeader
          kind={playlist ? (playlist.is_public ? 'Public playlist' : 'Private playlist') : 'Playlist'}
          title={title}
          description={description || tracks.length + ' tracks'}
          art={art || tracks[0]?.artworkUrl.lg}
        />
        {collage && (
          <div className="playlist-collage" aria-hidden="true">
            {Array.from({ length: 4 }, (_, i) => (
              <Artwork key={i} src={(tracks[i] || tracks[i % tracks.length]).artworkUrl.sm} />
            ))}
          </div>
        )}
      </div>
      <PlayActions tracks={tracks}>
        {owns && (
          <>
            <Button variant="secondary" onClick={() => setMode('edit')}>
              <Pencil size={16} /> Edit playlist
            </Button>
            <IconButton label="Delete playlist" onClick={() => setMode('delete')}>
              <Trash2 size={16} />
            </IconButton>
          </>
        )}
        {shareable && (
          <Button variant="secondary" onClick={() => void share()}>
            <Link2 size={16} /> Copy link
          </Button>
        )}
      </PlayActions>
      {owns && tracks.length > 0 ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={reorder}>
          <SortableContext items={tracks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            <div className="track-list" role="list">
              {tracks.map((track, index) => (
                <SortableTrack
                  key={track.id}
                  track={track}
                  index={index}
                  tracks={tracks}
                  remove={() => library.changeTrack(id, track, false)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      ) : tracks.length ? (
        <TrackList tracks={tracks} />
      ) : (
        <EmptyState
          title="This playlist is empty"
          description="Add songs from search or pick a recommendation below."
        />
      )}
      {owns && recommendations.length > 0 && (
        <Shelf title="Recommended tracks">
          <div className="track-list">
            {recommendations.map((track) => (
              <div key={track.id} className="library-list-item">
                <Artwork src={track.artworkUrl.sm} />
                <strong>{track.title}</strong>
                <IconButton
                  className="ml-auto"
                  label={'Add ' + track.title}
                  onClick={() => library.changeTrack(id, track, true)}
                >
                  <Plus size={18} />
                </IconButton>
              </div>
            ))}
          </div>
        </Shelf>
      )}
      {shareable && tracks.length > 0 && <HorizontalAd />}
      {mode === 'edit' && playlist && (
        <EditPlaylist
          playlist={playlist}
          onClose={() => setMode(null)}
          onSaved={() => {
            setMode(null)
            void saved.refetch()
            void library.refresh('playlists')
            notify('Playlist updated.')
          }}
        />
      )}
      {mode === 'delete' && (
        <Modal
          title="Delete this playlist?"
          onClose={() => {
            if (!working) setMode(null)
          }}
        >
          <p>“{title}” and its track list will be permanently deleted.</p>
          <Button onClick={() => void destroy()} disabled={working}>
            Delete playlist
          </Button>
        </Modal>
      )}
    </>
  )
}
