import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Clock3, ExternalLink, Play, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Artwork, Button, EmptyState, IconButton, Shelf, Skeleton, Tabs } from '@/components/ui'
import {
  AlbumCard,
  ArtistCard,
  PlaylistCard,
  SourceBadge,
  playTrack,
} from '@/components/cards/MusicCards'
import TrackList from '@/components/cards/TrackList'
import { useDebounced } from '@/components/ui/SearchInput'
import { genres, useCatalogSearch } from '@/services/catalog'
import { useAuth } from '@/services/supabase/auth'
import { database } from '@/services/supabase/client'
import { clean } from '@/lib/format'
import { artistNames, canPlay } from '@/types/music'

const filters = ['All', 'Songs', 'Artists', 'Albums', 'Playlists']
const searchKey = 'wavelo-searches'
function readSearches() {
  try {
    return (JSON.parse(localStorage.getItem(searchKey) || '[]') as string[]).filter(
      (item) => typeof item === 'string',
    )
  } catch {
    return []
  }
}
export default function Search() {
  const [params, setParams] = useSearchParams()
  const term = clean(params.get('q') || '', 100)
  const q = useDebounced(term)
  const filter = params.get('type') || 'All'
  const [local, setLocal] = useState(readSearches)
  const { session } = useAuth()
  const user = session?.user.id
  const client = useQueryClient()
  const historyKey = ['searches', user]
  const { data: remote } = useQuery({
    queryKey: historyKey,
    queryFn: async () => {
      const { data, error } = await database()
        .from('recent_searches')
        .select('query')
        .eq('user_id', user!)
        .order('created_at', { ascending: false })
        .limit(12)
      if (error) throw error
      return data.map((row) => row.query as string)
    },
    enabled: Boolean(user),
  })
  const search = useCatalogSearch(q)
  useEffect(() => {
    if (q.length < 2) return
    const timer = setTimeout(() => {
      if (!user) {
        const next = [q, ...readSearches().filter((x) => x !== q)].slice(0, 12)
        localStorage.setItem(searchKey, JSON.stringify(next))
        setLocal(next)
      } else
        void database()
          .from('recent_searches')
          .upsert(
            { user_id: user, query: q, created_at: new Date().toISOString() },
            { onConflict: 'user_id,query' },
          )
          .then(() => client.invalidateQueries({ queryKey: ['searches', user] }))
    }, 850)
    return () => clearTimeout(timer)
  }, [q, user, client])
  async function remove(value: string) {
    if (user) {
      await database().from('recent_searches').delete().eq('query', value).eq('user_id', user)
      await client.invalidateQueries({ queryKey: historyKey })
    } else {
      const next = local.filter((item) => item !== value)
      localStorage.setItem(searchKey, JSON.stringify(next))
      setLocal(next)
    }
  }
  const recent = user ? remote || [] : local
  const results = search.data
  const top = results?.tracks.find(canPlay) || results?.tracks[0]
  function switchFilter(type: string) {
    setParams({ q: term, ...(type === 'All' ? {} : { type }) }, { replace: true })
  }
  if (!term || term.length < 2)
    return (
      <>
        <div className="page-intro">
          <h1>Search</h1>
          <p>Find tracks, artists, albums, and playlists.</p>
        </div>
        {recent.length > 0 && (
          <Shelf title="Recent searches">
            <div className="inline-row">
              {recent.map((value) => (
                <div className="recent-search" key={value}>
                  <Link to={'/search?' + new URLSearchParams({ q: value })}>
                    <Clock3 size={15} />
                    {value}
                  </Link>
                  <IconButton label={'Remove ' + value} onClick={() => void remove(value)}>
                    <X size={15} />
                  </IconButton>
                </div>
              ))}
            </div>
          </Shelf>
        )}
        <Shelf title="Browse by genre">
          <div className="genre-grid">
            {genres.map((genre) => (
              <Link
                className="genre-card"
                key={genre.name}
                to={'/search?' + new URLSearchParams({ q: genre.name })}
                style={{ backgroundColor: genre.color }}
              >
                <strong>{genre.name}</strong>
                <Artwork src={genre.art} />
              </Link>
            ))}
          </div>
        </Shelf>
      </>
    )
  return (
    <>
      <div className="page-intro">
        <h1>Search</h1>
        <p>Results for “{term}”</p>
      </div>
      <Tabs values={filters} value={filter} onChange={switchFilter} label="Search result types" />
      {q !== term || search.isPending ? (
        <div className="form-stack">
          <Skeleton className="h-48" />
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : results ? (
        <>
          {filter === 'All' && top && (
            <section className="top-result">
              <Artwork src={top.artworkUrl.lg} />
              <div>
                <p>Top result</p>
                <Link to={'/track/' + top.id}>
                  <h2>{top.title}</h2>
                </Link>
                <p>{artistNames(top)}</p>
                <div className="inline-row mt-3">
                  <SourceBadge track={top} />
                  {canPlay(top) ? (
                    <Button onClick={() => playTrack(top, results.tracks)}>
                      <Play size={15} fill="currentColor" /> Play
                    </Button>
                  ) : (
                    top.sourceUrl && (
                      <a
                        className="button button-secondary"
                        href={top.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <ExternalLink size={15} />{' '}
                        {top.promotionalPreview ? 'Preview on Apple' : 'View source'}
                      </a>
                    )
                  )}
                </div>
              </div>
            </section>
          )}
          {(filter === 'All' || filter === 'Songs') && results.tracks.length > 0 && (
            <Shelf title="Songs">
              <TrackList tracks={filter === 'All' ? results.tracks.slice(0, 6) : results.tracks} />
            </Shelf>
          )}
          {(filter === 'All' || filter === 'Artists') && results.artists.length > 0 && (
            <Shelf title="Artists">
              <div className="card-grid">
                {results.artists.slice(0, filter === 'All' ? 5 : 40).map((artist) => (
                  <ArtistCard key={artist.id} artist={artist} />
                ))}
              </div>
            </Shelf>
          )}
          {(filter === 'All' || filter === 'Albums') && results.albums.length > 0 && (
            <Shelf title="Albums">
              <div className="card-grid">
                {results.albums.slice(0, filter === 'All' ? 5 : 40).map((album) => (
                  <AlbumCard key={album.id} album={album} />
                ))}
              </div>
            </Shelf>
          )}
          {(filter === 'All' || filter === 'Playlists') && results.playlists.length > 0 && (
            <Shelf title="Playlists">
              <div className="card-grid">
                {results.playlists.slice(0, filter === 'All' ? 5 : 40).map((playlist) => (
                  <PlaylistCard key={playlist.id} playlist={playlist} />
                ))}
              </div>
            </Shelf>
          )}
          {!(filter === 'All'
            ? [...results.tracks, ...results.artists, ...results.albums, ...results.playlists].length
            : filter === 'Songs'
              ? results.tracks.length
              : filter === 'Artists'
                ? results.artists.length
                : filter === 'Albums'
                  ? results.albums.length
                  : results.playlists.length) && (
            <EmptyState
              title="No results found"
              description={
                results.partial
                  ? 'Some catalogs are unavailable. Try another term or search again.'
                  : 'Try a different spelling or search for an artist.'
              }
            >
              {results.partial && (
                <Button variant="secondary" onClick={() => void search.refetch()}>
                  Try again
                </Button>
              )}
            </EmptyState>
          )}
        </>
      ) : (
        <EmptyState title="Search unavailable">
          <Button onClick={() => void search.refetch()}>Try again</Button>
        </EmptyState>
      )}
    </>
  )
}
