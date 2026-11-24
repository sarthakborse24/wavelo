import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
import { clean } from '@/lib/format'
import type { AlbumRef, ArtistRef, Track } from '@/types/music'
import { useAuth } from './auth'
import { check, database, supabase } from './client'
import {
  emptyLibrary,
  loadLibrary,
  loadPlaylist,
  recordHistory,
  writeLike,
  writePlaylistTrack,
  type HistoryItem,
  type LibraryData,
  type Playlist,
  type PlaylistDetail,
} from './library'
const localHistoryKey = 'wavelo-listening-history'
function readLocalHistory(): HistoryItem[] {
  try {
    const stored = JSON.parse(localStorage.getItem(localHistoryKey) || '[]')
    return Array.isArray(stored) ? stored : []
  } catch {
    return []
  }
}
const libraryKey = (user?: string) => ['my-library', user || 'guest'] as const
export const playlistKey = (id: string) => ['playlist', id] as const
export const usePlaylist = (id: string, enabled: boolean) =>
  useQuery({ queryKey: playlistKey(id), queryFn: () => loadPlaylist(id), enabled, retry: 0 })
export function useLibraryData() {
  const { session } = useAuth()
  const user = session?.user.id
  return useQuery({
    queryKey: libraryKey(user),
    queryFn: () =>
      user ? loadLibrary(user) : Promise.resolve({ ...emptyLibrary, history: readLocalHistory() }),
    staleTime: 30000,
  })
}
export function useLibrary() {
  const { session } = useAuth()
  const user = session?.user.id
  const query = useLibraryData()
  const data = query.data || emptyLibrary
  const navigate = useNavigate()
  const location = useLocation()
  const client = useQueryClient()
  const key = libraryKey(user)
  const notify = useUi.getState().notify
  const signIn = () => {
    notify('Sign in to save music to your library.')
    navigate('/login', { state: { from: location.pathname + location.search } })
  }
  const refresh = () => client.invalidateQueries({ queryKey: key })
  const likeMutation = useMutation({
    scope: { id: 'like-' + user },
    mutationFn: ({ track, liked }: { track: Track; liked: boolean }) => writeLike(user!, track, liked),
    onMutate: async ({ track, liked }) => {
      await client.cancelQueries({ queryKey: key })
      client.setQueryData<LibraryData>(key, (old) => {
        const previous = old || emptyLibrary
        return {
          ...previous,
          likes: liked
            ? [track, ...previous.likes.filter((t) => t.id !== track.id)]
            : previous.likes.filter((t) => t.id !== track.id),
        }
      })
    },
    onError: (_error, { track, liked }) => {
      client.setQueryData<LibraryData>(key, (old) =>
        old
          ? {
              ...old,
              likes: liked
                ? old.likes.filter((t) => t.id !== track.id)
                : [track, ...old.likes.filter((t) => t.id !== track.id)],
            }
          : old,
      )
      notify('Could not update Liked Songs.')
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: ['like', user] }) === 1) void refresh()
    },
    mutationKey: ['like', user],
  })
  const playlistMutation = useMutation({
    scope: { id: 'playlist-track-' + user },
    mutationKey: ['playlist-track', user],
    mutationFn: ({ id, track, add }: { id: string; track: Track; add: boolean }) =>
      writePlaylistTrack(id, track, add),
    onMutate: async ({ id, track, add }) => {
      await client.cancelQueries({ queryKey: playlistKey(id) })
      const before = client.getQueryData<PlaylistDetail>(playlistKey(id))
      const existing = before?.tracks.findIndex((t) => t.id === track.id)
      client.setQueryData<PlaylistDetail>(playlistKey(id), (old) => {
        if (!old) return old
        return {
          ...old,
          tracks: add
            ? old.tracks.some((t) => t.id === track.id)
              ? old.tracks
              : [...old.tracks, track]
            : old.tracks.filter((t) => t.id !== track.id),
        }
      })
      return { existing }
    },
    onError: (_err, { id, track, add }, context) => {
      if (context?.existing !== undefined)
        client.setQueryData<PlaylistDetail>(playlistKey(id), (old) => {
          if (!old) return old
          if (add)
            return {
              ...old,
              tracks: context.existing === -1 ? old.tracks.filter((t) => t.id !== track.id) : old.tracks,
            }
          const tracks = old.tracks.filter((t) => t.id !== track.id)
          if (context.existing !== undefined && context.existing >= 0)
            tracks.splice(context.existing, 0, track)
          return { ...old, tracks }
        })
      notify('Could not update the playlist.')
    },
    onSuccess: (_void, { add }) => notify(add ? 'Added to playlist.' : 'Removed from playlist.'),
    onSettled: (_data, _error, { id }) => {
      void client.invalidateQueries({ queryKey: playlistKey(id) })
      void refresh()
    },
  })
  function toggleLike(track: Track) {
    if (!user) {
      signIn()
      return
    }
    likeMutation.mutate({
      track,
      liked: !client.getQueryData<LibraryData>(key)?.likes.some((t) => t.id === track.id),
    })
  }
  function changeTrack(id: string, track: Track, add: boolean) {
    if (!user) {
      signIn()
      return
    }
    playlistMutation.mutate({ id, track, add })
  }
  async function toggleSnapshot(kind: 'artist' | 'album', value: ArtistRef | AlbumRef) {
    if (!user) {
      signIn()
      return
    }
    try {
      const table = kind === 'artist' ? 'followed_artists' : 'saved_albums'
      const column = kind + '_id'
      const active = (kind === 'artist' ? data.artists : data.albums).some(
        (item) => item.id === value.id,
      )
      const db = database()
      const result = active
        ? await db.from(table).delete().eq('user_id', user).eq(column, value.id)
        : await db
            .from(table)
            .upsert(
              { user_id: user, [column]: value.id, [kind + '_snapshot']: value },
              { ignoreDuplicates: true },
            )
      check(result.error)
      await refresh()
      notify(active ? 'Removed from your library.' : 'Saved to your library.')
    } catch {
      notify('Could not update your library.')
    }
  }
  async function createPlaylist(name: string) {
    if (!user) {
      signIn()
      return
    }
    const { data, error } = await database()
      .from('playlists')
      .insert({ name: clean(name, 100), owner_id: user })
      .select()
      .single()
    check(error)
    await refresh()
    notify('Playlist created.')
    return data as Playlist
  }
  async function reorder(id: string, tracks: Track[]) {
    const before = client.getQueryData<PlaylistDetail>(playlistKey(id))
    client.setQueryData<PlaylistDetail>(playlistKey(id), (old) => (old ? { ...old, tracks } : old))
    try {
      check(
        (await database().rpc('reorder_playlist', { p_id: id, order_ids: tracks.map((t) => t.id) }))
          .error,
      )
    } catch {
      client.setQueryData(playlistKey(id), before)
      notify('Could not reorder this playlist.')
    } finally {
      void client.invalidateQueries({ queryKey: playlistKey(id) })
    }
  }
  function listened(track: Track, elapsed: number) {
    if (user) {
      void recordHistory(track, elapsed)
        .then(refresh)
        .catch(() => notify('Could not sync listening history.'))
      return
    }
    const history = [
      {
        id: crypto.randomUUID(),
        track,
        played_at: new Date().toISOString(),
        duration_played_ms: elapsed,
      },
      ...readLocalHistory(),
    ].slice(0, 100)
    try {
      localStorage.setItem(localHistoryKey, JSON.stringify(history))
      void refresh()
    } catch {
      /* browser storage is unavailable */
    }
  }
  async function clearHistory() {
    if (user) check((await database().from('listening_history').delete().eq('user_id', user)).error)
    else localStorage.removeItem(localHistoryKey)
    await refresh()
    notify('Listening history cleared.')
  }
  return {
    user,
    data,
    query,
    signIn,
    refresh,
    toggleLike,
    toggleSnapshot,
    changeTrack,
    createPlaylist,
    reorder,
    listened,
    clearHistory,
  }
}
export function useLibraryRealtime() {
  const { session } = useAuth()
  const client = useQueryClient()
  const user = session?.user.id
  useEffect(() => {
    if (!supabase || !user) return
    const db = supabase
    const channel = db
      .channel('playlists:' + user)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'playlists', filter: 'owner_id=eq.' + user },
        () => {
          void client.invalidateQueries({ queryKey: libraryKey(user) })
          void client.invalidateQueries({ queryKey: ['playlist'] })
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'playlist_tracks' }, () => {
        void client.invalidateQueries({ queryKey: ['playlist'] })
      })
      .subscribe()
    return () => {
      void db.removeChannel(channel)
    }
  }, [user, client])
}
export function useQueueActions() {
  const notify = useUi.getState().notify
  return {
    next: (track: Track) => {
      usePlayer.getState().addNext(track)
      notify('Added to play next.')
    },
    append: (track: Track) => {
      usePlayer.getState().addLast(track)
      notify('Added to queue.')
    },
  }
}
