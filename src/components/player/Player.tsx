import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Heart,
  ListMusic,
  Maximize2,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Artwork, Button, Dropdown, EmptyState, IconButton, Modal, Slider, Tabs } from '@/components/ui'
import { featuredTracks } from '@/services/catalog'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
import { artistNames, providerName } from '@/types/music'
import { coverFallback, timestamp } from '@/lib/format'
import { getMeter, useAudio } from '@/hooks/useAudio'
import { useDominantColor } from '@/hooks/useDominantColor'
import { useLibrary, useLibraryData } from '@/services/supabase/useLibrary'

const quickKeys = [
  ['Space', 'Play / pause'],
  ['← / →', 'Seek 5 seconds'],
  ['Shift + ← / →', 'Previous / next'],
  ['↑ / ↓', 'Change volume'],
  ['M', 'Mute'],
  ['L', 'Like track'],
  ['S', 'Shuffle'],
  ['R', 'Repeat'],
  ['/', 'Focus search'],
  ['?', 'Keyboard shortcuts'],
]
const fallback = featuredTracks[0]
function startOrToggle() {
  const p = usePlayer.getState()
  if (p.track) p.toggle()
  else if (fallback) p.playTracks(featuredTracks)
}
function Transport({ expanded = false }: { expanded?: boolean }) {
  const track = usePlayer((s) => s.track)
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  return (
    <div className={'transport ' + (expanded ? 'transport-expanded' : '')}>
      <IconButton
        label="Shuffle"
        aria-pressed={shuffle}
        className={shuffle ? 'active-control' : ''}
        onClick={usePlayer.getState().toggleShuffle}
      >
        <Shuffle size={16} />
      </IconButton>
      <IconButton label="Previous track" disabled={!track} onClick={usePlayer.getState().back}>
        <SkipBack size={17} fill="currentColor" />
      </IconButton>
      <IconButton
        label={playing ? 'Pause playback' : 'Play audio'}
        className="play-toggle"
        onClick={startOrToggle}
      >
        {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
      </IconButton>
      <IconButton label="Next track" disabled={!track} onClick={() => usePlayer.getState().next()}>
        <SkipForward size={17} fill="currentColor" />
      </IconButton>
      <IconButton
        label={'Repeat ' + repeat}
        aria-pressed={repeat !== 'off'}
        className={repeat !== 'off' ? 'active-control' : ''}
        onClick={usePlayer.getState().cycleRepeat}
      >
        {repeat === 'one' ? <Repeat1 size={16} /> : <Repeat size={16} />}
      </IconButton>
    </div>
  )
}
function Progress() {
  const position = usePlayer((s) => s.position)
  const duration = usePlayer((s) => s.duration)
  return (
    <div className="progress">
      <span>{timestamp(position)}</span>
      <Slider
        label="Seek playback"
        value={position}
        max={duration || 1}
        onChange={usePlayer.getState().seek}
        disabled={!duration}
      />
      <span>{timestamp(duration || fallback?.durationMs / 1000)}</span>
    </div>
  )
}
function MobileSheet() {
  const open = useUi((s) => s.fullscreen)
  const track = usePlayer((s) => s.track) || fallback
  const [tab, setTab] = useState('Now Playing')
  const touch = useRef<{ y: number; x: number } | undefined>(undefined)
  const color = useDominantColor(open ? track?.artworkUrl.md : undefined)
  if (!open || !track) return null
  const close = () => useUi.getState().openPlayer(false)
  return (
    <Modal title="Now Playing" onClose={close} className="now-sheet">
      <div
        className="now-stage"
        style={
          {
            '--art-color': color,
            '--playing-art': track.artworkUrl.lg
              ? 'url("' + track.artworkUrl.lg.replace(/["\\]/g, '') + '")'
              : 'none',
          } as CSSProperties
        }
        onTouchStart={(e) => {
          touch.current = { y: e.touches[0].clientY, x: e.touches[0].clientX }
        }}
        onTouchEnd={(e) => {
          const start = touch.current
          if (
            start &&
            e.changedTouches[0].clientY - start.y > 100 &&
            Math.abs(e.changedTouches[0].clientX - start.x) < 60
          )
            close()
        }}
      >
        <div className="sheet-toolbar">
          <IconButton label="Close now playing" onClick={close}>
            <ChevronDown size={27} />
          </IconButton>
          <Tabs
            label="Now playing sections"
            values={['Now Playing', 'Queue', 'Lyrics']}
            value={tab}
            onChange={setTab}
          />
          <div className="sheet-spacer" />
        </div>
        {tab === 'Now Playing' ? (
          <>
            <Artwork
              src={track.artworkUrl.lg}
              fallback={coverFallback('/track/' + track.id)}
              className="sheet-art"
              eager
            />
            <Visualizer />
            <div className="sheet-title">
              <h2>{track.title}</h2>
              <p>{artistNames(track)}</p>
            </div>
            <Progress />
            <Transport expanded />
            <SheetActions />
            <UpNext />
          </>
        ) : tab === 'Queue' ? (
          <Queue />
        ) : (
          <EmptyState
            title="Lyrics unavailable"
            description="This source hasn’t provided lyrics for the track."
          />
        )}
      </div>
    </Modal>
  )
}
function SheetActions() {
  const library = useLibrary()
  const track = usePlayer((s) => s.track) || fallback
  const muted = usePlayer((s) => s.muted)
  const volume = usePlayer((s) => s.volume)
  const { data: likes } = useLibraryData('likes', Boolean(track))
  const liked = Boolean(likes?.some((t) => t.id === track?.id))
  return (
    <div className="sheet-actions">
      <IconButton
        label={muted ? 'Unmute' : 'Mute'}
        aria-pressed={muted}
        onClick={usePlayer.getState().toggleMute}
      >
        {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
      </IconButton>
      <Slider
        label="Now playing volume"
        value={muted ? 0 : volume}
        onChange={usePlayer.getState().setVolume}
      />
      {track && (
        <IconButton
          label={liked ? 'Unlike track' : 'Like track'}
          aria-pressed={liked}
          className={liked ? 'active-control' : ''}
          onClick={() => {
            if (!library.user) useUi.getState().openPlayer(false)
            library.toggleLike(track)
          }}
        >
          <Heart size={19} fill={liked ? 'currentColor' : 'none'} />
        </IconButton>
      )}
    </div>
  )
}
function Visualizer() {
  const bars = useRef<HTMLDivElement>(null)
  const playing = usePlayer((s) => s.playing)
  useEffect(() => {
    const el = bars.current
    if (!el || !playing || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const analyser = getMeter()
    if (!analyser) return
    const bins = new Uint8Array(analyser.frequencyBinCount)
    let id = 0
    const draw = () => {
      analyser.getByteFrequencyData(bins)
      Array.from(el.children).forEach(
        (bar, i) => ((bar as HTMLElement).style.height = 3 + bins[i * 3] / 12 + 'px'),
      )
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [playing])
  return (
    <div className={'visualizer ' + (playing ? 'visualizer-active' : '')} ref={bars} aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <i style={{ animationDelay: (i % 7) * -0.11 + 's', height: 4 + (i % 5) * 2 + 'px' }} key={i} />
      ))}
    </div>
  )
}
function UpNext() {
  const next = usePlayer((s) => s.upcoming[0])
  if (!next) return null
  return (
    <div className="up-next">
      <span>Up next</span>
      <Artwork src={next.artworkUrl.sm} />
      <div>
        <strong>{next.title}</strong>
        <small>{artistNames(next)}</small>
      </div>
    </div>
  )
}
function Queue() {
  const upcoming = usePlayer((s) => s.upcoming)
  const player = usePlayer.getState()
  return (
    <div className="queue">
      <div className="inline-row justify-between">
        <h3>Up next</h3>
        {upcoming.length > 0 && (
          <Button variant="ghost" onClick={player.clear}>
            Clear queue
          </Button>
        )}
      </div>
      {upcoming.length === 0 ? (
        <EmptyState
          title="Queue is empty"
          description="Play a collection or add tracks from their menu."
        />
      ) : (
        upcoming.map((track, index) => (
          <div key={track.id + ':' + index} className="queue-row">
            <button type="button" className="queue-track" onClick={() => player.jump(index)}>
              <Artwork src={track.artworkUrl.sm} />
              <span>
                <strong>{track.title}</strong>
                <small>{artistNames(track)}</small>
              </span>
            </button>
            <Dropdown
              label={'Queue actions for ' + track.title}
              trigger={
                <span className="button button-icon">
                  <MoreHorizontal size={16} />
                </span>
              }
            >
              <button disabled={index === 0} onClick={() => player.reorder(index, index - 1)}>
                <ChevronUp size={16} /> Move up
              </button>
              <button
                disabled={index === upcoming.length - 1}
                onClick={() => player.reorder(index, index + 1)}
              >
                <ChevronDown size={16} /> Move down
              </button>
              <button onClick={() => player.remove(index)}>
                <X size={16} /> Remove
              </button>
            </Dropdown>
          </div>
        ))
      )}
    </div>
  )
}
export function PlayerPanel() {
  const panel = useUi((s) => s.panel)
  const track = usePlayer((s) => s.track) || fallback
  if (!panel) return null
  return (
    <aside
      className="player-panel"
      aria-label={panel === 'queue' ? 'Play queue' : 'Now playing details'}
    >
      <div className="panel-header">
        <h2>{panel === 'queue' ? 'Play queue' : 'Now Playing'}</h2>
        <IconButton label="Close player panel" onClick={() => useUi.getState().setPanel(null)}>
          <X size={20} />
        </IconButton>
      </div>
      {panel === 'queue' ? (
        <Queue />
      ) : track ? (
        <>
          <Artwork src={track.artworkUrl.lg} className="panel-art" />
          <h3>{track.title}</h3>
          <p>{artistNames(track)}</p>
          <Visualizer />
          <p className="body-copy">
            Music via{' '}
            <a className="link-button" href={track.sourceUrl} target="_blank" rel="noreferrer">
              {providerName[track.provider]}
            </a>
          </p>
          {track.license && (
            <a
              className="link-button"
              href={
                track.license.startsWith('https://creativecommons.org/')
                  ? track.license
                  : track.sourceUrl
              }
              target="_blank"
              rel="noreferrer"
            >
              License: {track.license}
            </a>
          )}
          <UpNext />
        </>
      ) : (
        <EmptyState title="Pick a track to get started" />
      )}
    </aside>
  )
}
export default function Player() {
  const library = useLibrary()
  const audio = useAudio(library.listened)
  const track = usePlayer((s) => s.track) || fallback
  const chosenTrack = usePlayer((s) => s.track)
  const playing = usePlayer((s) => s.playing)
  const volume = usePlayer((s) => s.volume)
  const muted = usePlayer((s) => s.muted)
  const panel = useUi((s) => s.panel)
  const shortcuts = useUi((s) => s.shortcuts)
  const navigate = useNavigate()
  const like = useRef(library.toggleLike)
  useEffect(() => {
    like.current = library.toggleLike
  }, [library.toggleLike])
  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.defaultPrevented ||
        event.repeat ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest('input,select,textarea,button,summary,[role=button]')))
      )
        return
      const player = usePlayer.getState()
      switch (event.key.toLowerCase()) {
        case ' ':
          startOrToggle()
          break
        case 'arrowleft':
          if (event.shiftKey) player.back()
          else player.seek(player.position - 5)
          break
        case 'arrowright':
          if (event.shiftKey) player.next()
          else player.seek(player.position + 5)
          break
        case 'arrowup':
          player.setVolume(player.volume + 0.05)
          break
        case 'arrowdown':
          player.setVolume(player.volume - 0.05)
          break
        case 'm':
          player.toggleMute()
          break
        case 'l':
          if (player.track) like.current(player.track)
          break
        case 's':
          player.toggleShuffle()
          break
        case 'r':
          player.cycleRepeat()
          break
        case '/': {
          const search = document.getElementById('global-search')
          if (search) search.focus()
          else navigate('/search')
          break
        }
        case '?':
          useUi.getState().showShortcuts(true)
          break
        default:
          return
      }
      event.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [navigate])
  const { data: likes } = useLibraryData('likes', Boolean(track))
  const liked = Boolean(likes?.some((t) => t.id === track?.id))
  function togglePanel(next: 'queue' | 'now') {
    useUi.getState().setPanel(panel === next ? null : next)
  }
  return (
    <>
      <audio ref={audio} preload="metadata" />
      <div className="player-bar" aria-label="Music player">
        <div className="current-track">
          <button
            type="button"
            className="current-details"
            onClick={() => useUi.getState().openPlayer(true)}
          >
            <span className="sr-only">Open Now Playing </span>
            <Artwork
              src={track?.artworkUrl.sm}
              fallback={track ? coverFallback('/track/' + track.id) : undefined}
              className="current-art"
            />
            <span>
              <strong>{track?.title || 'Choose a track'}</strong>
              <small>{track ? artistNames(track) : 'Nothing is playing'}</small>
            </span>
          </button>
          {track && (
            <IconButton
              label={liked ? 'Unlike track' : 'Like track'}
              aria-pressed={liked}
              onClick={() => library.toggleLike(track)}
              className={liked ? 'active-control desktop-like' : 'desktop-like'}
            >
              <Heart size={17} fill={liked ? 'currentColor' : 'none'} />
            </IconButton>
          )}
        </div>
        <div className="player-center">
          <Transport />
          <Progress />
        </div>
        <div className="player-extra">
          <IconButton
            label="Now Playing details"
            aria-pressed={panel === 'now'}
            className={panel === 'now' ? 'active-control' : ''}
            onClick={() => togglePanel('now')}
          >
            <Play size={16} />
          </IconButton>
          <IconButton
            label="Queue"
            aria-pressed={panel === 'queue'}
            className={panel === 'queue' ? 'active-control' : ''}
            onClick={() => togglePanel('queue')}
          >
            <ListMusic size={18} />
          </IconButton>
          <IconButton
            label={muted ? 'Unmute' : 'Mute'}
            aria-pressed={muted}
            onClick={usePlayer.getState().toggleMute}
          >
            {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </IconButton>
          <Slider label="Volume" value={muted ? 0 : volume} onChange={usePlayer.getState().setVolume} />
          <IconButton label="Fullscreen player" onClick={() => useUi.getState().openPlayer(true)}>
            <Maximize2 size={16} />
          </IconButton>
        </div>
        <IconButton
          label={playing ? 'Pause playback' : 'Play audio'}
          className="mini-play"
          onClick={startOrToggle}
        >
          {playing ? <Pause size={21} fill="currentColor" /> : <Play size={21} fill="currentColor" />}
        </IconButton>
        <div className="sr-only" aria-live="polite">
          {chosenTrack ? 'Selected ' + chosenTrack.title + ' by ' + artistNames(chosenTrack) : ''}
        </div>
      </div>
      <MobileSheet />
      {shortcuts && (
        <Modal title="Keyboard shortcuts" onClose={() => useUi.getState().showShortcuts(false)}>
          <dl className="shortcut-list">
            {quickKeys.map(([key, label]) => (
              <div key={key}>
                <dt>{label}</dt>
                <dd>
                  <kbd>{key}</kbd>
                </dd>
              </div>
            ))}
          </dl>
          <Link
            to="/settings"
            className="link-button"
            onClick={() => useUi.getState().showShortcuts(false)}
          >
            Open settings
          </Link>
        </Modal>
      )}
    </>
  )
}
