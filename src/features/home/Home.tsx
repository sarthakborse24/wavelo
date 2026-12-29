import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useInView } from 'framer-motion'
import { Clock3, Heart, Play, Sparkles } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Artwork, Button, Carousel, EmptyState, Shelf, Skeleton } from '@/components/ui'
import { ArtistCard, PlaylistCard, TrackCard } from '@/components/cards/MusicCards'
import { HorizontalAd } from '@/components/HorizontalAd'
import {
  appleOptions,
  featuredTracks,
  freshOptions,
  mixes,
  searchOptions,
  trendingOptions,
} from '@/services/catalog'
import { unique } from '@/services/providers/shared'
import { useLibraryData, useRecentHistory } from '@/services/supabase/useLibrary'
import { usePlayer } from '@/stores/player'
import { canPlay, type Track } from '@/types/music'
import { appName } from '@/config'

const LazyTrackList = lazy(() => import('@/components/cards/TrackList'))

function HomeTrackList({ tracks }: { tracks: Track[] }) {
  return (
    <Suspense fallback={<Skeleton className="h-28" />}>
      <LazyTrackList tracks={tracks} />
    </Suspense>
  )
}

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}
export default function Home() {
  const [params] = useSearchParams()
  const section = params.get('section')
  const [ready, setReady] = useState(false)
  const shelves = useRef<HTMLDivElement>(null)
  const shelvesNear = useInView(shelves, { once: true, margin: '220px' })
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 400)
    return () => window.clearTimeout(timer)
  }, [])
  const trending = useQuery({
    ...trendingOptions,
    enabled: ready || section === 'trending' || section === 'artists',
  })
  const fresh = useQuery({ ...freshOptions, enabled: section === 'fresh' || (ready && shelvesNear) })
  const apple = useQuery({ ...appleOptions, enabled: section === 'previews' || (ready && shelvesNear) })
  const { data: profile } = useLibraryData('profile')
  const { data: history = [] } = useRecentHistory(!section)
  const recent = unique(history.map((h) => h.track))
  const top = trending.data?.length ? trending.data : featuredTracks
  const counts: Record<string, number> = {}
  for (const t of recent) for (const genre of t.genres || []) counts[genre] = (counts[genre] || 0) + 1
  const favorite = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || ''
  const recommended = useQuery({
    ...searchOptions(favorite),
    enabled: !section && ready && favorite.length >= 2,
  })
  const forYou =
    recommended.data?.tracks
      .filter((t) => canPlay(t) && !recent.some((r) => r.id === t.id))
      .slice(0, 10) || []
  const artists = unique(top.flatMap((t) => t.artists))
  const name = profile?.display_name?.split(/\s+/)[0]
  function start() {
    const playable = top.filter(canPlay)
    if (playable.length) usePlayer.getState().playTracks(playable)
  }
  if (section) {
    const rows = section === 'fresh' ? fresh.data : section === 'previews' ? apple.data : top
    const pending = section === 'fresh' ? fresh.isPending : section === 'previews' && apple.isPending
    const title =
      section === 'fresh'
        ? 'Fresh Free Music'
        : section === 'previews'
          ? 'Popular Previews'
          : section === 'artists'
            ? 'Top Artists'
            : 'Trending right now'
    return (
      <>
        <h1>{title}</h1>
        {pending ? (
          <Skeleton className="h-44" />
        ) : section === 'artists' ? (
          <div className="card-grid">
            {artists.map((artist) => (
              <ArtistCard key={artist.id} artist={artist} />
            ))}
          </div>
        ) : rows?.length ? (
          <HomeTrackList tracks={rows} />
        ) : (
          <EmptyState
            title="Catalog unavailable"
            description="Check back later or explore another source."
          />
        )}
        {!pending && Boolean(section === 'artists' ? artists.length : rows?.length) && (
          <HorizontalAd key={section} />
        )}
      </>
    )
  }
  return (
    <>
      <div className="page-intro">
        <h1>
          {greeting()}
          {name ? ', ' + name : ''}
        </h1>
        <p>Find something new to listen to.</p>
      </div>
      <section className="discovery-hero" aria-label="Featured collection">
        <picture className="discovery-image" aria-hidden="true">
          <source media="(max-width: 767px)" srcSet="/art/hero-mobile.jpg" />
          <img src="/art/hero.jpg" width={1800} height={600} alt="" {...{ fetchpriority: 'high' }} />
        </picture>
        <div className="hero-copy">
          <span className="hero-kicker">
            <Sparkles size={14} /> {appName} Discovery
          </span>
          <h2>
            Find your
            <br />
            frequency<span>.</span>
          </h2>
          <p>Explore independent music and find your next favorite.</p>
          <div className="inline-row hero-actions">
            <Button onClick={start}>
              <Play size={16} fill="currentColor" /> Play trending
            </Button>
            <Link className="button hero-secondary" to="/search">
              Explore music
            </Link>
          </div>
        </div>
      </section>
      <section className="quick-section">
        <h2>Quick picks</h2>
        <div className="quick-grid">
          <Link to="/liked" className="quick-card">
            <span className="quick-icon quick-like">
              <Heart size={21} fill="currentColor" />
            </span>
            <strong>Liked Songs</strong>
          </Link>
          {mixes.slice(0, 2).map((mix) => (
            <Link to={'/playlist/mix:' + mix.id} className="quick-card" key={mix.id}>
              <Artwork src={mix.art} />
              <strong>{mix.title}</strong>
            </Link>
          ))}
          <Link to="/history" className="quick-card">
            <span className="quick-icon quick-history">
              <Clock3 size={22} />
            </span>
            <strong>Recently Played</strong>
          </Link>
          {mixes.slice(2).map((mix) => (
            <Link to={'/playlist/mix:' + mix.id} className="quick-card" key={mix.id}>
              <Artwork src={mix.art} />
              <strong>{mix.title}</strong>
            </Link>
          ))}
        </div>
      </section>
      <Shelf
        title="Trending right now"
        description="Tracks making waves on Audius"
        to="/?section=trending"
      >
        <Carousel label="trending tracks">
          {top.slice(0, 15).map((track) => (
            <TrackCard key={track.id} track={track} collection={top} />
          ))}
        </Carousel>
      </Shelf>
      {recent.length > 0 && (
        <Shelf title="Recently Played" to="/history">
          <Carousel label="recent tracks">
            {recent.map((track) => (
              <TrackCard key={track.id} track={track} collection={recent} />
            ))}
          </Carousel>
        </Shelf>
      )}
      <Shelf
        title="Made For You"
        description={favorite ? 'Inspired by your ' + favorite + ' listening' : 'Mixes to start with'}
      >
        <Carousel label="recommendations">
          {forYou.length
            ? forYou.map((track) => <TrackCard key={track.id} track={track} collection={forYou} />)
            : mixes.map((mix) => (
                <PlaylistCard
                  key={mix.id}
                  playlist={{
                    id: 'mix:' + mix.id,
                    title: mix.title,
                    description: mix.description,
                    artworkUrl: { sm: mix.art, md: mix.art, lg: mix.art },
                    tracks: mix.tracks,
                  }}
                />
              ))}
        </Carousel>
      </Shelf>
      <div ref={shelves}>
        <Shelf
          title="Fresh Free Music"
          description="Creative Commons music from Jamendo"
          to="/?section=fresh"
        >
          {fresh.isPending ? (
            <div className="carousel" aria-hidden="true">
              {[1, 2, 3, 4, 5].map((x) => (
                <Skeleton key={x} className="aspect-square" />
              ))}
            </div>
          ) : fresh.data?.length ? (
            <Carousel label="fresh tracks">
              {fresh.data.map((track) => (
                <TrackCard key={track.id} track={track} collection={fresh.data} />
              ))}
            </Carousel>
          ) : (
            <div className="section-note">
              Jamendo is currently unavailable.{' '}
              <button type="button" className="link-button" onClick={() => void fresh.refetch()}>
                Try again
              </button>
            </div>
          )}
        </Shelf>
        <Shelf
          title="Popular Previews"
          description="Discover more on Apple Music"
          to="/?section=previews"
        >
          {apple.isPending ? (
            <Skeleton className="h-28" />
          ) : apple.data?.length ? (
            <HomeTrackList tracks={apple.data.slice(0, 5)} />
          ) : (
            <div className="section-note">
              Apple’s catalog is currently unavailable.{' '}
              <button type="button" className="link-button" onClick={() => void apple.refetch()}>
                Try again
              </button>
            </div>
          )}
        </Shelf>
      </div>
      <Shelf title="Top Artists" to="/?section=artists">
        <Carousel label="top artists">
          {artists.slice(0, 15).map((artist) => (
            <ArtistCard key={artist.id} artist={artist} />
          ))}
        </Carousel>
      </Shelf>
      <HorizontalAd />
    </>
  )
}
