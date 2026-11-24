import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { canPlay, type Track } from '@/types/music'
export type Repeat = 'off' | 'all' | 'one'
interface PlayerState {
  track?: Track
  upcoming: Track[]
  previous: Track[]
  collection: Track[]
  playing: boolean
  requested: boolean
  serial: number
  position: number
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: Repeat
  seekSerial: number
  playTracks: (tracks: Track[], start?: number, shuffle?: boolean) => void
  toggle: () => void
  pause: () => void
  next: (reason?: 'ended' | 'error') => void
  back: () => void
  seek: (seconds: number) => void
  addNext: (track: Track) => void
  addLast: (track: Track) => void
  remove: (index: number) => void
  reorder: (from: number, to: number) => void
  clear: () => void
  jump: (index: number) => void
  setVolume: (n: number) => void
  toggleMute: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
}
const moved = <T>(items: T[], from: number, to: number) => {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}
function randomize<T>(items: T[]) {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}
const startTrack = (track: Track, state: PlayerState) => ({
  track,
  playing: false,
  requested: true,
  serial: state.serial + 1,
  position: 0,
  duration:
    track.playbackType === 'preview' ? Math.min(track.durationMs / 1000, 30) : track.durationMs / 1000,
})
export const usePlayer = create<PlayerState>()(
  persist(
    (set, get) => ({
      upcoming: [],
      previous: [],
      collection: [],
      playing: false,
      requested: false,
      serial: 0,
      position: 0,
      duration: 0,
      volume: 0.72,
      muted: false,
      shuffle: false,
      repeat: 'off',
      seekSerial: 0,
      playTracks(tracks, start = 0, shuffle) {
        const state = get()
        const selected = tracks[start]
        if (!selected || !canPlay(selected)) return
        const randomized = shuffle ?? state.shuffle
        const upcoming = randomized
          ? randomize(tracks.filter((t, index) => index !== start && canPlay(t)))
          : tracks.slice(start + 1).filter(canPlay)
        set({
          ...startTrack(selected, state),
          upcoming,
          previous: randomized ? [] : tracks.slice(0, start).filter(canPlay),
          collection: tracks.filter(canPlay),
          shuffle: randomized,
        })
      },
      toggle() {
        const state = get()
        if (state.track) set({ requested: !state.requested })
      },
      pause() {
        set({ requested: false, playing: false })
      },
      next(reason) {
        const state = get()
        if (!state.track) return
        if (reason === 'ended' && state.repeat === 'one') {
          set(startTrack(state.track, state))
          return
        }
        const tracks =
          state.upcoming.length || state.repeat !== 'all' || reason === 'error'
            ? state.upcoming
            : state.shuffle
              ? randomize(state.collection)
              : state.collection
        const [track, ...upcoming] = tracks
        if (!track) {
          set({ requested: false, playing: false })
          return
        }
        set({
          ...startTrack(track, state),
          upcoming,
          previous: [...state.previous, state.track].slice(-100),
        })
      },
      back() {
        const state = get()
        if (!state.track) return
        if (state.position > 3 || !state.previous.length) {
          state.seek(0)
          return
        }
        const previous = state.previous.slice(0, -1)
        const track = state.previous.at(-1)!
        set({ ...startTrack(track, state), previous, upcoming: [state.track, ...state.upcoming] })
      },
      seek(seconds) {
        set((state) => ({
          position: Math.min(state.duration, Math.max(0, seconds)),
          seekSerial: state.seekSerial + 1,
        }))
      },
      addNext(track) {
        if (canPlay(track)) set((state) => ({ upcoming: [track, ...state.upcoming] }))
      },
      addLast(track) {
        if (canPlay(track)) set((state) => ({ upcoming: [...state.upcoming, track] }))
      },
      remove(index) {
        set((state) => ({ upcoming: state.upcoming.filter((_, i) => i !== index) }))
      },
      reorder(from, to) {
        set((state) => ({ upcoming: moved(state.upcoming, from, to) }))
      },
      clear() {
        set({ upcoming: [], collection: [] })
      },
      jump(index) {
        const state = get()
        const track = state.upcoming[index]
        if (!track) return
        set({
          ...startTrack(track, state),
          upcoming: state.upcoming.slice(index + 1),
          previous: [
            ...state.previous,
            ...(state.track ? [state.track] : []),
            ...state.upcoming.slice(0, index),
          ].slice(-100),
        })
      },
      setVolume(volume) {
        set({ volume: Math.min(1, Math.max(0, volume)), muted: false })
      },
      toggleMute() {
        set((state) => ({ muted: !state.muted }))
      },
      toggleShuffle() {
        set((state) => {
          if (!state.shuffle) return { shuffle: true, upcoming: randomize(state.upcoming) }
          const positions = new Map(state.collection.map((track, index) => [track.id, index]))
          const ordered = [...state.upcoming].sort(
            (a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity),
          )
          return { shuffle: false, upcoming: ordered }
        })
      },
      cycleRepeat() {
        set((state) => ({
          repeat: state.repeat === 'off' ? 'all' : state.repeat === 'all' ? 'one' : 'off',
        }))
      },
    }),
    {
      name: 'wavelo-player',
      storage: createJSONStorage(() => window.localStorage),
      partialize: ({
        track,
        upcoming,
        previous,
        collection,
        position,
        duration,
        volume,
        muted,
        shuffle,
        repeat,
      }) => ({
        track,
        upcoming,
        previous,
        collection,
        position,
        duration,
        volume,
        muted,
        shuffle,
        repeat,
      }),
    },
  ),
)
