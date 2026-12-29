import type { CSSProperties, ReactNode } from 'react'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Bookmark, ExternalLink, Play, Shuffle, UserPlus } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Artwork, Button, Carousel, EmptyState, Shelf, Skeleton, Tabs } from '@/components/ui'
import { AlbumCard, ArtistCard, SourceBadge } from '@/components/cards/MusicCards'
import TrackList from '@/components/cards/TrackList'
import { HorizontalAd } from '@/components/HorizontalAd'
import { useDominantColor } from '@/hooks/useDominantColor'
import { safeUrl, timestamp } from '@/lib/format'
import { albumOptions, artistOptions, trackOptions } from '@/services/catalog'
import { useLibrary, useLibraryData } from '@/services/supabase/useLibrary'
import { usePlayer } from '@/stores/player'
import { artistNames, canPlay, providerName, type Track } from '@/types/music'

export function DetailHeader({
  kind,
  title,
  description,
  art,
  banner,
  artist = false,
  children,
}: {
  kind: string
  title: string
  description?: string
  art?: string
  banner?: string
  artist?: boolean
  children?: ReactNode
}) {
  const color = useDominantColor(safeUrl(art))
  const safeBanner = safeUrl(banner)
  return (
    <header
      className={'detail-header ' + (artist ? 'detail-artist' : '')}
      style={
        {
          '--art-color': color,
          '--detail-banner': safeBanner ? 'url("' + safeBanner.replace(/["\\]/g, '') + '")' : 'none',
        } as CSSProperties
      }
    >
      <Artwork src={safeUrl(art)} className="detail-art" eager />
      <div className="detail-copy">
        <span className="detail-type">{kind}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
        {children}
      </div>
    </header>
  )
}
export function PlayActions({ tracks, children }: { tracks: Track[]; children?: ReactNode }) {
  const list = tracks.filter(canPlay)
  const p = usePlayer.getState()
  return (
    <div className="detail-actions">
      {list.length > 0 && (
        <>
          <Button onClick={() => p.playTracks(list, 0, false)}>
            <Play size={16} fill="currentColor" /> Play
          </Button>
          <Button
            variant="secondary"
            onClick={() => p.playTracks(list, Math.floor(Math.random() * list.length), true)}
          >
            <Shuffle size={16} /> Shuffle
          </Button>
        </>
      )}
      {children}
    </div>
  )
}
export function DetailLoading() {
  return (
    <div className="form-stack">
      <Skeleton className="h-64" />
      <Skeleton className="h-12" />
      <Skeleton className="h-44" />
    </div>
  )
}
export function DetailError({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      title="This page is unavailable"
      description="The source may be temporarily offline or the item may have been removed."
    >
      <Button onClick={onRetry}>Try again</Button>
      <Link className="link-button" to="/search">
        Back to search
      </Link>
    </EmptyState>
  )
}
export function AlbumPage() {
  const { id = '' } = useParams()
  const query = useQuery(albumOptions(id))
  const library = useLibrary()
  const { data: savedAlbums } = useLibraryData('albums', Boolean(query.data))
  if (query.isPending) return <DetailLoading />
  if (!query.data) return <DetailError onRetry={() => void query.refetch()} />
  const { album, tracks } = query.data
  const saved = Boolean(savedAlbums?.some((item) => item.id === album.id))
  return (
    <>
      <DetailHeader
        kind={album.kind || 'Album'}
        title={album.title}
        art={album.artworkUrl?.lg}
        description={[album.artist?.name, album.year, tracks.length + ' tracks']
          .filter(Boolean)
          .join(' · ')}
      />
      <PlayActions tracks={tracks}>
        <Button
          variant="secondary"
          aria-pressed={saved}
          onClick={() => void library.toggleSnapshot('album', album)}
        >
          <Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save album'}
        </Button>
      </PlayActions>
      <TrackList tracks={tracks} />
      {tracks.length > 0 && <HorizontalAd />}
    </>
  )
}
export function ArtistPage() {
  const { id = '' } = useParams()
  const query = useQuery(artistOptions(id))
  const library = useLibrary()
  const { data: followedArtists } = useLibraryData('artists', Boolean(query.data))
  const [tab, setTab] = useState('Albums')
  if (query.isPending) return <DetailLoading />
  if (!query.data) return <DetailError onRetry={() => void query.refetch()} />
  const { artist, tracks, albums, related } = query.data
  const followed = Boolean(followedArtists?.some((item) => item.id === artist.id))
  const filtered = albums.filter((item) =>
    tab === 'Singles' ? item.kind === 'Single' : item.kind !== 'Single',
  )
  return (
    <>
      <DetailHeader
        kind="Artist"
        title={artist.name}
        art={artist.artworkUrl?.lg}
        banner={artist.banner}
        artist
        description={
          artist.followers !== undefined
            ? new Intl.NumberFormat().format(artist.followers) + ' followers'
            : undefined
        }
      />
      <PlayActions tracks={tracks}>
        <Button
          variant="secondary"
          aria-pressed={followed}
          onClick={() => void library.toggleSnapshot('artist', artist)}
        >
          <UserPlus size={16} /> {followed ? 'Following' : 'Follow'}
        </Button>
      </PlayActions>
      {artist.description && <p className="detail-description">{artist.description}</p>}
      <Shelf title="Popular tracks">
        <TrackList tracks={tracks.slice(0, 15)} />
      </Shelf>
      <Shelf title="Discography">
        <Tabs values={['Albums', 'Singles']} value={tab} onChange={setTab} />
        {filtered.length ? (
          <Carousel label="discography">
            {filtered.map((album) => (
              <AlbumCard key={album.id} album={album} />
            ))}
          </Carousel>
        ) : (
          <p className="section-note">No {tab.toLowerCase()} are listed by this provider.</p>
        )}
      </Shelf>
      {related.length > 0 && (
        <Shelf title="Related artists">
          <Carousel label="related artists">
            {related.map((item) => (
              <ArtistCard key={item.id} artist={item} />
            ))}
          </Carousel>
        </Shelf>
      )}
      {Boolean(artist.description || tracks.length || albums.length) && <HorizontalAd />}
    </>
  )
}
export function TrackPage() {
  const { id = '' } = useParams()
  const query = useQuery(trackOptions(id))
  if (query.isPending) return <DetailLoading />
  if (!query.data) return <DetailError onRetry={() => void query.refetch()} />
  const track = query.data
  const source = safeUrl(track.sourceUrl)
  const license = safeUrl(track.license)
  return (
    <>
      <DetailHeader
        kind="Track"
        title={track.title}
        art={track.artworkUrl.lg}
        description={[artistNames(track), timestamp(track.durationMs / 1000)]
          .filter(Boolean)
          .join(' · ')}
      >
        <div className="mt-3">
          <SourceBadge track={track} />
        </div>
      </DetailHeader>
      <PlayActions tracks={[track]}>
        {source && (
          <a className="button button-secondary" href={source} target="_blank" rel="noreferrer">
            <ExternalLink size={16} />{' '}
            {track.promotionalPreview ? 'Preview on Apple' : 'Open in ' + providerName[track.provider]}
          </a>
        )}
      </PlayActions>
      <TrackList tracks={[track]} />
      <Shelf title="Credits">
        <p>Music via {providerName[track.provider]}.</p>
        {track.promotionalPreview && <p>Preview provided courtesy of iTunes.</p>}
        {track.license && (
          <p>
            License{' '}
            {license ? (
              <a className="link-button" href={license} target="_blank" rel="noreferrer">
                {license}
              </a>
            ) : (
              track.license
            )}
          </p>
        )}
      </Shelf>
      <HorizontalAd />
    </>
  )
}
