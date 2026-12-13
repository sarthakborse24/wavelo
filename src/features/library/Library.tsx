import { useState } from 'react'
import { Clock3, Grid2X2, Heart, List, Plus } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Artwork, Button, EmptyState, IconButton, Modal, Skeleton, Tabs } from '@/components/ui'
import { SearchInput } from '@/components/ui/SearchInput'
import { AlbumCard, ArtistCard, PlaylistCard } from '@/components/cards/MusicCards'
import TrackList from '@/components/cards/TrackList'
import { DetailHeader, PlayActions } from '@/features/catalog/Detail'
import { useAuth } from '@/services/supabase/auth'
import type { HistoryItem } from '@/services/supabase/library'
import { useLibrary, useLibraryData, useListeningHistory } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'
import { artistNames, type PlaylistRef } from '@/types/music'
import { safeUrl } from '@/lib/format'

const choices = ['Playlists', 'Liked Songs', 'Artists', 'Albums'] as const
export function Gate({ title, description }: { title: string; description: string }) {
  const library = useLibrary()
  return (
    <EmptyState title={title} description={description}>
      <Button onClick={library.signIn}>Sign in</Button>
      <Link className="link-button" to="/search">
        Browse music
      </Link>
    </EmptyState>
  )
}
export function Library() {
  const library = useLibrary()
  const auth = useAuth()
  const [tab, setTab] = useState<(typeof choices)[number]>(choices[0]),
    [view, setView] = useState('grid'),
    [sort, setSort] = useState('recent')
  const queries = {
    Playlists: useLibraryData('playlists', tab === 'Playlists'),
    'Liked Songs': useLibraryData('likes', tab === 'Liked Songs'),
    Artists: useLibraryData('artists', tab === 'Artists'),
    Albums: useLibraryData('albums', tab === 'Albums'),
  }
  const current = queries[tab]
  const {
    Playlists: { data: playlists = [] },
    'Liked Songs': { data: likes = [] },
    Artists: { data: artists = [] },
    Albums: { data: albums = [] },
  } = queries
  if (auth.pending) return <Skeleton className="h-52" />
  const create = () => (library.user ? useUi.getState().showModal('create') : library.signIn())
  const order = <T,>(items: T[], name: (item: T) => string) =>
    sort === 'alpha' ? [...items].sort((a, b) => name(a).localeCompare(name(b))) : items
  function playlist(item: (typeof playlists)[number]): PlaylistRef {
    const art = safeUrl(item.cover_url || undefined) || ''
    return {
      id: item.id,
      title: item.name,
      description: item.description,
      artworkUrl: { sm: art, md: art, lg: art },
    }
  }
  return (
    <>
      <div className="page-intro library-intro">
        <div>
          <h1>Your Library</h1>
          <p>Playlists and favorites you’ve saved.</p>
        </div>
        <Button onClick={create}>
          <Plus size={17} /> Create playlist
        </Button>
      </div>
      <div className="library-toolbar">
        <Tabs
          values={choices}
          value={tab}
          onChange={(value) => setTab(choices.find((choice) => choice === value) || choices[0])}
        />
        <div className="inline-row">
          <select
            className="control"
            aria-label="Sort library"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="recent">Recently added</option>
            <option value="alpha">Alphabetical</option>
          </select>
          <IconButton
            label="Grid view"
            aria-pressed={view === 'grid'}
            className={view === 'grid' ? 'active-control' : ''}
            onClick={() => setView('grid')}
          >
            <Grid2X2 size={17} />
          </IconButton>
          <IconButton
            label="List view"
            aria-pressed={view === 'list'}
            className={view === 'list' ? 'active-control' : ''}
            onClick={() => setView('list')}
          >
            <List size={18} />
          </IconButton>
        </div>
      </div>
      {!library.user ? (
        <Gate
          title="Make it yours"
          description="Sign in to create playlists, like songs, and follow artists."
        />
      ) : current.isPending ? (
        <Skeleton className="h-52" />
      ) : current.isError ? (
        <EmptyState title="Library unavailable">
          <Button onClick={() => void current.refetch()}>Try again</Button>
        </EmptyState>
      ) : !current.data.length ? (
        <EmptyState
          title={'No ' + tab.toLowerCase() + ' yet'}
          description="Saved music will appear here."
        >
          {tab === 'Playlists' ? (
            <Button onClick={create}>Create a playlist</Button>
          ) : (
            <Link className="link-button" to="/search">
              Browse music
            </Link>
          )}
        </EmptyState>
      ) : tab === 'Liked Songs' ? (
        <TrackList tracks={order(likes, (track) => track.title)} />
      ) : view === 'grid' ? (
        <div className="card-grid">
          {tab === 'Playlists'
            ? order(playlists, (p) => p.name).map((p) => (
                <PlaylistCard key={p.id} playlist={playlist(p)} />
              ))
            : tab === 'Artists'
              ? order(artists, (a) => a.name).map((a) => <ArtistCard key={a.id} artist={a} />)
              : order(albums, (a) => a.title).map((a) => <AlbumCard key={a.id} album={a} />)}
        </div>
      ) : (
        <div className="track-list">
          {(tab === 'Playlists'
            ? order(playlists, (p) => p.name).map((p) => ({
                id: p.id,
                label: p.name,
                art: p.cover_url || undefined,
                to: '/playlist/',
              }))
            : tab === 'Artists'
              ? order(artists, (a) => a.name).map((a) => ({
                  id: a.id,
                  label: a.name,
                  art: a.artworkUrl?.sm,
                  to: '/artist/',
                }))
              : order(albums, (a) => a.title).map((a) => ({
                  id: a.id,
                  label: a.title,
                  art: a.artworkUrl?.sm,
                  to: '/album/',
                }))
          ).map((item) => (
            <Link className="library-list-item" key={item.id} to={item.to + item.id}>
              <Artwork src={safeUrl(item.art)} />
              {item.label}
            </Link>
          ))}
        </div>
      )}
      <div className="inline-row mt-5">
        <Link className="button button-secondary" to="/history">
          <Clock3 size={16} /> Listening history
        </Link>
      </div>
    </>
  )
}
export function Liked() {
  const library = useLibrary()
  const { pending } = useAuth()
  const likesQuery = useLibraryData('likes')
  const likes = likesQuery.data || []
  const [search, setSearch] = useState('')
  const filtered = likes.filter((t) =>
    (t.title + ' ' + artistNames(t)).toLowerCase().includes(search.trim().toLowerCase()),
  )
  return (
    <>
      <div className="liked-wrap">
        <DetailHeader kind="Your library" title="Liked Songs" description={likes.length + ' songs'}>
          <Heart size={22} className="mt-3" color="var(--accent-text)" fill="currentColor" />
        </DetailHeader>
      </div>
      {pending || (library.user && likesQuery.isPending) ? (
        <Skeleton className="mt-4 h-28" />
      ) : !library.user ? (
        <Gate title="Keep the songs you love" description="Sign in to add tracks to Liked Songs." />
      ) : likesQuery.isError ? (
        <EmptyState title="Liked Songs unavailable">
          <Button onClick={() => void likesQuery.refetch()}>Try again</Button>
        </EmptyState>
      ) : (
        <>
          <PlayActions tracks={filtered} />
          <SearchInput value={search} onChange={setSearch} placeholder="Search in Liked Songs" />
          <div className="mt-4">
            {filtered.length ? (
              <TrackList tracks={filtered} />
            ) : (
              <EmptyState title={search ? 'No matching songs' : 'No liked songs yet'} />
            )}
          </div>
        </>
      )}
    </>
  )
}
export function History() {
  const library = useLibrary()
  const history = useListeningHistory()
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const days = new Map<string, HistoryItem[]>()
  for (const item of history.data?.pages.flatMap((page) => page.items) || []) {
    const day = new Date(item.played_at).toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
    const dayItems = days.get(day)
    if (dayItems) dayItems.push(item)
    else days.set(day, [item])
  }
  async function clear() {
    setBusy(true)
    try {
      await library.clearHistory()
      setConfirm(false)
    } catch {
      useUi.getState().notify('Could not clear listening history.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="page-intro library-intro">
        <div>
          <h1>Listening History</h1>
          <p>Find the tracks you’ve listened to recently.</p>
        </div>
        {days.size > 0 && (
          <Button variant="secondary" onClick={() => setConfirm(true)}>
            Clear history
          </Button>
        )}
      </div>
      {history.isPending ? (
        <Skeleton className="h-48" />
      ) : history.isError && !history.data ? (
        <EmptyState title="History unavailable">
          <Button onClick={() => void history.refetch()}>Try again</Button>
        </EmptyState>
      ) : days.size ? (
        [...days.entries()].map(([day, items]) => (
          <section className="shelf" key={day}>
            <h2 className="mb-3">{day}</h2>
            <TrackList tracks={items.map((item) => item.track)} />
          </section>
        ))
      ) : (
        <EmptyState
          title="Nothing played yet"
          description="Tracks appear here after 30 seconds of playback or halfway through shorter tracks."
        >
          <Link to="/" className="link-button">
            Explore music
          </Link>
        </EmptyState>
      )}
      {history.hasNextPage && (
        <Button
          variant="secondary"
          disabled={history.isFetching}
          onClick={() => void history.fetchNextPage()}
        >
          {history.isFetchingNextPage
            ? 'Loading…'
            : history.isFetchNextPageError
              ? 'Retry loading more'
              : 'Load more'}
        </Button>
      )}
      {confirm && (
        <Modal
          title="Clear listening history?"
          onClose={() => {
            if (!busy) setConfirm(false)
          }}
        >
          <p>Your listening history will be permanently deleted.</p>
          <Button onClick={() => void clear()} disabled={busy}>
            Clear history
          </Button>
        </Modal>
      )}
    </>
  )
}
