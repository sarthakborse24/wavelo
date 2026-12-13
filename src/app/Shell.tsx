import { useEffect, useState, type ReactNode } from 'react'
import {
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Heart,
  House,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  UserRound,
} from 'lucide-react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Artwork, Avatar, Dropdown, IconButton, Logo, Toast } from '@/components/ui'
import { SearchInput } from '@/components/ui/SearchInput'
import { appName } from '@/config'

const mainItems = [
  { to: '/', label: 'Home', icon: House },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'Your Library', icon: BookOpen },
]
const mobileItems = [...mainItems, { to: '/profile', label: 'Profile', icon: UserRound }]
export interface ShellProps {
  children: ReactNode
  player?: ReactNode
  panel?: ReactNode
  name?: string
  avatar?: string
  playlists?: { id: string; name: string; cover_url?: string | null }[]
  theme: 'dark' | 'light'
  toggleTheme: () => void
  createPlaylist: () => void
  signOut?: () => void
  message?: string
}
export function Shell({
  children,
  player,
  panel,
  name,
  avatar,
  playlists = [],
  theme,
  toggleTheme,
  createPlaylist,
  signOut,
  message,
}: ShellProps) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('wavelo-sidebar') === 'closed')
  const [offline, setOffline] = useState(!navigator.onLine)
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [query, setQuery] = useState('')
  useEffect(() => {
    setQuery(location.pathname === '/search' ? params.get('q') || '' : '')
  }, [location.pathname, params])
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  const search = (value: string) => {
    const onSearchPage = location.pathname === '/search'
    const next = new URLSearchParams()
    if (value) next.set('q', value)
    const type = onSearchPage ? params.get('type') : null
    if (type) next.set('type', type)
    navigate({ pathname: '/search', search: next.toString() }, { replace: onSearchPage })
  }
  return (
    <div className={collapsed ? 'app-shell sidebar-collapsed' : 'app-shell'}>
      <a href="#main" className="sr-only focus:not-sr-only">
        Skip to content
      </a>
      <aside className="sidebar">
        <Link to="/" className="brand" aria-label={appName + ' home'}>
          <Logo />
          <span className="label">
            {appName}
            <span style={{ color: 'var(--pink)' }}>.</span>
          </span>
        </Link>
        <nav aria-label="Main navigation">
          {mainItems.map(({ to, label, icon: Icon }) => (
            <NavLink to={to} end={to === '/'} className="nav-item" key={to} title={label}>
              <Icon size={19} />
              <span className="label">{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-group">
          <span className="sidebar-label">Your collection</span>
          <button type="button" className="nav-item" onClick={createPlaylist} title="Create playlist">
            <Plus size={19} />
            <span className="label">Create Playlist</span>
          </button>
          <NavLink to="/liked" className="nav-item" title="Liked Songs">
            <Heart size={18} color="var(--accent-text)" />
            <span className="label">Liked Songs</span>
          </NavLink>
          <NavLink to="/history" className="nav-item" title="Listening History">
            <Clock3 size={18} />
            <span className="label">Listening History</span>
          </NavLink>
          {playlists.length > 0 && (
            <div className="sidebar-list">
              {playlists.map((p) => (
                <NavLink className="nav-item" key={p.id} to={'/playlist/' + p.id}>
                  <Artwork src={p.cover_url || undefined} />
                  <span>{p.name}</span>
                </NavLink>
              ))}
            </div>
          )}
        </div>
        <div className="sidebar-footer">
          <Link to="/settings" className="nav-item">
            <Settings size={17} />
            <span className="label">Settings</span>
          </Link>
          <IconButton
            label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            onClick={() => {
              localStorage.setItem('wavelo-sidebar', collapsed ? 'open' : 'closed')
              setCollapsed(!collapsed)
            }}
          >
            {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
          </IconButton>
        </div>
      </aside>
      <div className="main-view">
        <header className="topbar">
          <div className="history-nav">
            <IconButton label="Go back" onClick={() => navigate(-1)}>
              <ChevronLeft size={20} />
            </IconButton>
            <IconButton label="Go forward" onClick={() => navigate(1)}>
              <ChevronRight size={20} />
            </IconButton>
          </div>
          <SearchInput
            value={query}
            onChange={(value) => {
              setQuery(value)
              search(value)
            }}
            onSubmit={() => search(query)}
            id="global-search"
            shortcut
          />
          <span className="topbar-spacer" />
          <IconButton
            label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
          <Dropdown
            label="Account menu"
            trigger={
              <span className="profile-trigger">
                <Avatar name={name || 'Guest'} src={avatar} />
                <ChevronDown className="profile-chevron" size={14} />
              </span>
            }
          >
            {name ? <Link to="/profile">Profile</Link> : <Link to="/login">Sign in</Link>}
            <Link to="/settings">Settings</Link>
            {signOut && (
              <button type="button" onClick={signOut}>
                Sign out
              </button>
            )}
          </Dropdown>
        </header>
        {offline && (
          <div className="offline" role="status">
            You’re offline. Streaming and sync will resume when you reconnect.
          </div>
        )}
        <main id="main" className="content">
          {children}
          <footer className="app-footer">
            <span>Music via Audius · Jamendo · Apple · MusicBrainz</span>
            <Link to="/terms">Terms</Link>
            <Link to="/privacy">Privacy</Link>
            <Link to="/contact">DMCA &amp; Contact</Link>
          </footer>
        </main>
      </div>
      {panel}
      {player}
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {mobileItems.map(({ to, label, icon: Icon }) => (
          <NavLink to={to} end={to === '/'} className="nav-item" key={to}>
            <Icon size={20} />
            {to === '/library' ? 'Library' : label}
          </NavLink>
        ))}
      </nav>
      <Toast>{message}</Toast>
    </div>
  )
}
