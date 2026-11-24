import { useEffect, useRef } from 'react'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
import { artistNames, type Track } from '@/types/music'

export type OnListen = (track: Track, elapsedMs: number) => void
let meter: AnalyserNode | undefined
export const getMeter = () => meter
function stream(track: Track) {
  if (!track.streamUrl) return undefined
  const url = new URL(track.streamUrl, window.location.href)
  if (
    track.provider === 'jamendo' &&
    url.hostname.endsWith('.jamendo.com') &&
    url.searchParams.has('format')
  ) {
    url.searchParams.set('format', useUi.getState().quality === 'high' ? 'mp32' : 'mp31')
  }
  return url.href
}
/** The root owns the only playback element. Store subscriptions run inside user gestures. */
export function useAudio(onListen: OnListen) {
  const ref = useRef<HTMLAudioElement>(null)
  const listen = useRef(onListen)
  useEffect(() => {
    listen.current = onListen
  }, [onListen])
  useEffect(() => {
    const audio = ref.current
    if (!audio) return
    let listened = 0,
      lastTime = 0,
      logged = false,
      restoreAt = 0,
      serial = -1,
      currentTrack: Track | undefined
    let context: AudioContext | undefined
    let audioSource: MediaStreamAudioSourceNode | undefined
    let capturedStream: MediaStream | undefined
    let capturedTrack: MediaStreamTrack | undefined
    let preconnect: HTMLLinkElement | undefined
    let nextOrigin = ''
    const session = 'mediaSession' in navigator ? navigator.mediaSession : undefined
    const state = usePlayer.getState
    function volume() {
      if (!audio) return
      const { crossfade } = useUi.getState()
      const { volume, muted } = state()
      const fade =
        crossfade && Number.isFinite(audio.duration)
          ? Math.min(
              1,
              audio.currentTime / Math.max(0.65, crossfade / 2),
              (audio.duration - audio.currentTime) / Math.max(0.65, crossfade / 2),
            )
          : 1
      audio.volume = Math.max(0, Math.min(1, volume * fade))
      audio.muted = muted
    }
    function initMeter() {
      // Capture playback for analysis without routing audible output through Web Audio.
      const capture = audio as
        | (HTMLAudioElement & {
            captureStream?: () => MediaStream
            mozCaptureStream?: () => MediaStream
          })
        | null
      const getStream = capture?.captureStream || capture?.mozCaptureStream
      if (!capture?.crossOrigin || !getStream || !window.AudioContext) {
        meter = undefined
        return
      }
      try {
        const media = (capturedStream ||= getStream.call(capture))
        const track = media.getAudioTracks()[0]
        if (!track) return
        if (!context) context = new AudioContext()
        if (capturedTrack !== track || !meter) {
          audioSource?.disconnect()
          capturedTrack = track
          audioSource = context.createMediaStreamSource(media)
          meter = context.createAnalyser()
          meter.fftSize = 256
          audioSource.connect(meter)
        }
        if (context.state === 'suspended') void context.resume().catch(() => {})
      } catch {
        meter = undefined
      }
    }
    function mediaMetadata() {
      if (!session || !currentTrack || !('MediaMetadata' in window)) return
      const { title, album, artworkUrl } = currentTrack
      session.metadata = new MediaMetadata({
        title,
        artist: artistNames(currentTrack),
        album: album?.title,
        artwork: artworkUrl.lg ? [{ src: new URL(artworkUrl.lg, location.href).href }] : [],
      })
    }
    function applyPlayback() {
      if (!audio?.getAttribute('src')) return
      if (!state().requested) {
        audio.pause()
        return
      }
      const loadSerial = serial
      void audio.play().catch((error: DOMException) => {
        if (serial !== loadSerial || !state().requested || error.name === 'AbortError') return
        if (error.name === 'NotAllowedError') {
          state().pause()
          useUi.getState().notify('Tap Play to start playback.')
        } else fail()
      })
    }
    function load() {
      if (!audio) return
      const player = state()
      const track = player.track
      if (!track?.streamUrl || (serial === player.serial && currentTrack?.id === track.id)) return
      const sameSource = currentTrack?.id === track.id && audio.getAttribute('src')
      serial = player.serial
      currentTrack = track
      listened = 0
      logged = false
      restoreAt = player.position
      lastTime = restoreAt
      if (sameSource && audio.readyState > 0) audio.currentTime = restoreAt
      else {
        audio.pause()
        const url = stream(track) || ''
        const origin = url ? new URL(url).origin : ''
        if (origin === 'https://api.audius.co' || origin === location.origin)
          audio.crossOrigin = 'anonymous'
        else audio.removeAttribute('crossorigin')
        audio.src = url
        audio.load()
      }
      mediaMetadata()
      if (player.requested) applyPlayback()
    }
    function warmNext() {
      const target = state().upcoming[0]
      const origin = target?.streamUrl ? new URL(target.streamUrl, location.href).origin : ''
      if (origin === nextOrigin) return
      preconnect?.remove()
      nextOrigin = origin
      if (!origin) return
      preconnect = document.createElement('link')
      preconnect.rel = 'preconnect'
      preconnect.href = origin
      document.head.append(preconnect)
    }
    function fail() {
      if (!currentTrack || !state().requested) return
      useUi
        .getState()
        .notify('This stream is unavailable. Check the original source or try another track.')
      state().next('error')
    }
    function metadata() {
      if (!audio || !Number.isFinite(audio.duration)) return
      const duration =
        currentTrack?.playbackType === 'preview' ? Math.min(30, audio.duration) : audio.duration
      usePlayer.setState({ duration })
      if (restoreAt > 0 && restoreAt < duration) audio.currentTime = restoreAt
      lastTime = audio.currentTime
    }
    function updateTime() {
      if (!audio || !currentTrack) return
      const position = audio.currentTime
      const delta = position - lastTime
      if (!audio.paused && !audio.seeking && delta > 0 && delta < 1.5) listened += delta
      lastTime = position
      if (Math.abs(state().position - position) > 0.15) usePlayer.setState({ position })
      const threshold = Math.min(30, state().duration / 2)
      if (!logged && threshold > 0 && listened >= threshold) {
        logged = true
        listen.current(currentTrack, Math.round(listened * 1000))
      }
      if (currentTrack.playbackType === 'preview' && position >= 30 && state().requested) {
        state().next('ended')
        return
      }
      volume()
      if (session && session.setPositionState && state().duration > 0) {
        try {
          session.setPositionState({
            duration: state().duration,
            position: Math.min(position, state().duration),
            playbackRate: 1,
          })
        } catch {
          /* browser is not ready */
        }
      }
    }
    function played() {
      initMeter()
      usePlayer.setState({ playing: true })
      if (session) session.playbackState = 'playing'
    }
    function paused() {
      if (state().playing) usePlayer.setState({ playing: false })
      if (session) session.playbackState = 'paused'
    }
    function ended() {
      state().next('ended')
      if (!state().requested) paused()
    }
    function seeked() {
      if (audio) lastTime = audio.currentTime
    }
    const events = {
      loadedmetadata: metadata,
      timeupdate: updateTime,
      playing: played,
      pause: paused,
      ended,
      error: fail,
      seeked,
    }
    for (const [name, fn] of Object.entries(events)) audio.addEventListener(name, fn)
    const controls: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
      play: () => {
        usePlayer.setState({ requested: true })
      },
      pause: () => state().pause(),
      nexttrack: () => state().next(),
      previoustrack: () => state().back(),
      seekbackward: (details) => state().seek(state().position - (details.seekOffset || 5)),
      seekforward: (details) => state().seek(state().position + (details.seekOffset || 5)),
      seekto: (details) => {
        if (details.seekTime !== undefined) state().seek(details.seekTime)
      },
    }
    for (const [action, fn] of Object.entries(controls)) {
      try {
        session?.setActionHandler(action as MediaSessionAction, fn)
      } catch {
        /* unsupported action */
      }
    }
    const unsubscribe = usePlayer.subscribe((next, prev) => {
      if (next.track?.id !== prev.track?.id || next.serial !== prev.serial) load()
      else if (next.requested !== prev.requested) applyPlayback()
      if (next.seekSerial !== prev.seekSerial) {
        restoreAt = next.position
        lastTime = next.position
        if (audio.readyState > 0) audio.currentTime = next.position
      }
      if (next.upcoming !== prev.upcoming) warmNext()
      if (next.volume !== prev.volume || next.muted !== prev.muted) volume()
    })
    load()
    volume()
    warmNext()
    return () => {
      unsubscribe()
      for (const [name, fn] of Object.entries(events)) audio.removeEventListener(name, fn)
      for (const action of Object.keys(controls)) {
        try {
          session?.setActionHandler(action as MediaSessionAction, null)
        } catch {
          /* unsupported action */
        }
      }
      preconnect?.remove()
      audioSource?.disconnect()
      capturedTrack = undefined
      meter = undefined
      if (context) void context.close().catch(() => {})
      audio.pause()
    }
  }, [])
  return ref
}
