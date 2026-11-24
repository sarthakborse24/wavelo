import { beforeEach, describe, expect, it, vi } from 'vitest'
import { usePlayer } from '@/stores/player'
import type { Track } from '@/types/music'
vi.hoisted(() => {
  const items = new Map<string, string>()
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => items.set(key, value),
      removeItem: (key: string) => items.delete(key),
      clear: () => items.clear(),
    },
  })
})
const fixture = (key: string, playable = true): Track => ({
  id: 'audius:' + key,
  provider: 'audius',
  title: key,
  artists: [{ id: 'audius:artist', name: 'Artist' }],
  artworkUrl: { sm: '', md: '', lg: '' },
  durationMs: 56000,
  playbackType: playable ? 'full' : 'none',
  streamUrl: playable ? 'https://api.audius.co/v1/tracks/' + key + '/stream' : undefined,
  sourceUrl: 'https://audius.co/',
})
const a = fixture('a'),
  b = fixture('b'),
  c = fixture('c')
beforeEach(() => {
  window.localStorage.clear()
  usePlayer.setState(usePlayer.getInitialState(), true)
})
describe('player state', () => {
  it('queues only playable tracks and restores previous tracks in order', () => {
    usePlayer.getState().playTracks([a, fixture('metadata', false), b, c])
    expect(usePlayer.getState().upcoming.map((t) => t.id)).toEqual([b.id, c.id])
    usePlayer.getState().next()
    expect(usePlayer.getState().track?.id).toBe(b.id)
    usePlayer.getState().back()
    expect(usePlayer.getState().track?.id).toBe(a.id)
    expect(usePlayer.getState().upcoming.map((t) => t.id)).toEqual([b.id, c.id])
  })
  it('avoids repeating a failed stream and stops at the end', () => {
    usePlayer.getState().playTracks([a, b])
    usePlayer.getState().cycleRepeat()
    usePlayer.getState().cycleRepeat()
    usePlayer.getState().next('ended')
    expect(usePlayer.getState().track?.id).toBe(a.id)
    usePlayer.getState().next('error')
    expect(usePlayer.getState().track?.id).toBe(b.id)
    usePlayer.getState().next('error')
    expect(usePlayer.getState().requested).toBe(false)
  })
  it('persists playback position and queue without the autoplay flag', () => {
    usePlayer.getState().playTracks([a, b])
    usePlayer.getState().seek(23)
    usePlayer.getState().setVolume(0.24)
    const state = JSON.parse(window.localStorage.getItem('wavelo-player')!).state
    expect(state).toMatchObject({ position: 23, volume: 0.24, track: a, upcoming: [b] })
    expect(state).not.toHaveProperty('requested')
  })
  it('adds, moves, jumps and clears queue entries', () => {
    const store = usePlayer.getState()
    store.playTracks([a, b])
    store.addNext(c)
    store.reorder(0, 1)
    expect(usePlayer.getState().upcoming.map((t) => t.id)).toEqual([b.id, c.id])
    store.jump(1)
    expect(usePlayer.getState().track?.id).toBe(c.id)
    store.clear()
    expect(usePlayer.getState().upcoming).toHaveLength(0)
  })
})
