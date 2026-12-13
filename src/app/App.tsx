import { lazy, Suspense, useEffect, useLayoutEffect } from 'react'
import { AnimatePresence, LazyMotion, m, useReducedMotion } from 'framer-motion'
import { Route, Routes, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { Shell } from '@/app/Shell'
import { ErrorBoundary, NotFound } from '@/app/ErrorPages'
import Home from '@/features/home/Home'
import Player, { PlayerPanel } from '@/components/player/Player'
import { Skeleton } from '@/components/ui'
import { isAuthPath, useAuth } from '@/services/supabase/auth'
import { supabase } from '@/services/supabase/client'
import { useLibrary, useLibraryData, useLibraryRealtime } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'
import { safeUrl } from '@/lib/format'

const Search = lazy(() => import('@/features/search/Search'))
const Auth = lazy(() => import('@/features/auth/Auth'))
const Playlist = lazy(() => import('@/features/playlist/Playlist'))
const CreatePlaylist = lazy(() =>
  import('@/features/playlist/Playlist').then((m) => ({ default: m.CreatePlaylist })),
)
const Album = lazy(() => import('@/features/catalog/Detail').then((m) => ({ default: m.AlbumPage })))
const Artist = lazy(() => import('@/features/catalog/Detail').then((m) => ({ default: m.ArtistPage })))
const Track = lazy(() => import('@/features/catalog/Detail').then((m) => ({ default: m.TrackPage })))
const Library = lazy(() => import('@/features/library/Library').then((m) => ({ default: m.Library })))
const Liked = lazy(() => import('@/features/library/Library').then((m) => ({ default: m.Liked })))
const History = lazy(() => import('@/features/library/Library').then((m) => ({ default: m.History })))
const Profile = lazy(() => import('@/features/settings/Settings').then((m) => ({ default: m.Profile })))
const Settings = lazy(() =>
  import('@/features/settings/Settings').then((m) => ({ default: m.Settings })),
)
const Legal = lazy(() => import('@/features/legal/Legal'))
const Styleguide = lazy(() => import('@/features/styleguide/Styleguide'))
const SyncPreferences = lazy(() =>
  import('@/features/settings/Settings').then((m) => ({
    default: function SyncPreferences() {
      m.useSyncPreferences()
      return null
    },
  })),
)
const loadMotion = () => import('./motion-features').then((module) => module.default)
function Loading() {
  return (
    <div className="route-loading" role="status" aria-label="Loading page">
      <Skeleton className="h-10 w-60 max-w-full" />
      <Skeleton className="h-64" />
      <Skeleton className="h-24" />
    </div>
  )
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const navigation = useNavigationType()
  const reduced = useReducedMotion()
  const library = useLibrary()
  const auth = useAuth()
  const theme = useUi((s) => s.theme)
  const toast = useUi((s) => s.toast)
  const showPlaylistModal = useUi((s) => s.modal === 'create')
  const authPage = isAuthPath(location.pathname)
  const { data: profile } = useLibraryData('profile', !authPage)
  const { data: playlists = [] } = useLibraryData('playlists', !authPage)
  useLibraryRealtime()
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    if (navigation !== 'POP') window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [location.pathname, navigation])
  useEffect(() => {
    if (auth.recovery && !auth.pending && location.pathname !== '/reset-password')
      navigate('/reset-password', { replace: true })
  }, [auth.recovery, auth.pending, navigate, location.pathname])
  async function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    useUi.getState().setTheme(next)
    if (library.user) {
      const { savePreferences } = await import('@/features/settings/Settings')
      await savePreferences(library.user).catch(() =>
        useUi.getState().notify('Theme updated on this device. Sync is unavailable.'),
      )
    }
  }
  async function signOut() {
    const result = await supabase?.auth.signOut()
    if (result?.error) {
      useUi.getState().notify('Could not sign out.')
      return
    }
    navigate('/')
    useUi.getState().notify('Signed out.')
  }
  return (
    <>
      {library.user && (
        <Suspense fallback={null}>
          <SyncPreferences />
        </Suspense>
      )}
      {authPage ? (
        <ErrorBoundary key={location.pathname}>
          <Suspense fallback={<Loading />}>
            <Auth />
          </Suspense>
        </ErrorBoundary>
      ) : (
        <Shell
          panel={<PlayerPanel />}
          name={
            library.user ? profile?.display_name || auth.session?.user.email || 'Listener' : undefined
          }
          avatar={safeUrl(profile?.avatar_url)}
          playlists={playlists}
          theme={theme}
          toggleTheme={() => void toggleTheme()}
          createPlaylist={() => (library.user ? useUi.getState().showModal('create') : library.signIn())}
          signOut={library.user ? () => void signOut() : undefined}
          message={toast}
        >
          <LazyMotion features={loadMotion} strict>
            <AnimatePresence mode="sync" initial={false}>
              <m.div
                key={location.pathname}
                initial={reduced ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.18 }}
              >
                <ErrorBoundary key={location.pathname}>
                  <Suspense fallback={<Loading />}>
                    <Routes location={location}>
                      <Route path="/" element={<Home />} />
                      <Route path="/search" element={<Search />} />
                      <Route path="/album/:id" element={<Album />} />
                      <Route path="/artist/:id" element={<Artist />} />
                      <Route path="/track/:id" element={<Track />} />
                      <Route path="/playlist/:id" element={<Playlist />} />
                      <Route path="/library" element={<Library />} />
                      <Route path="/liked" element={<Liked />} />
                      <Route path="/history" element={<History />} />
                      <Route path="/profile" element={<Profile />} />
                      <Route path="/settings" element={<Settings />} />
                      <Route path="/styleguide" element={<Styleguide />} />
                      {['terms', 'privacy', 'contact', 'dmca'].map((path) => (
                        <Route key={path} path={'/' + path} element={<Legal />} />
                      ))}
                      <Route path="*" element={<NotFound />} />
                    </Routes>
                  </Suspense>
                </ErrorBoundary>
              </m.div>
            </AnimatePresence>
          </LazyMotion>
        </Shell>
      )}
      <div hidden={authPage}>
        <Player />
      </div>
      {showPlaylistModal && !authPage && (
        <Suspense fallback={null}>
          <CreatePlaylist />
        </Suspense>
      )}
    </>
  )
}
