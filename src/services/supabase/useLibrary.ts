import { useEffect } from 'react'
import {
  queryOptions,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useLocation, useNavigate } from 'react-router-dom'
import { usePlayer } from '@/stores/player'
import { useUi } from '@/stores/ui'
import { clean } from '@/lib/format'
import type { AlbumRef, ArtistRef, Track } from '@/types/music'
import { useAuth } from './auth'
import { check, database, supabase } from './client'
import {
  libraryLoaders,
  loadHistory,
  loadPlaylist,
  recordHistory,
  writeLike,
  writePlaylistTrack,
  type HistoryCursor,
  type HistoryItem,
  type HistoryPage,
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
type LibrarySection = keyof LibraryData
const libraryKey = (user: string | undefined, section: LibrarySection) =>
  ['my-library', user || 'guest', section] as const
const historyKey = (user?: string) => ['my-library', user || 'guest', 'history'] as const
const playlistKey = (id: string, user?: string) => ['playlist', id, user || 'guest'] as const
const recentHistorySize = 12
const historyPageSize = 40

function libraryOptions<Section extends LibrarySection>(user: string | undefined, section: Section) {
  return queryOptions({
    queryKey: libraryKey(user, section),
    queryFn: (): Promise<LibraryData[Section]> => libraryLoaders[section](user!),
    staleTime: 30000,
  })
}
export function usePlaylist(id: string, enabled: boolean) {
  const { session, pending } = useAuth()
  return useQuery({
    queryKey: playlistKey(id, session?.user.id),
    queryFn: () => loadPlaylist(id),
    enabled: enabled && !pending,
    retry: 0,
  })
}
export function useLibraryData<Section extends LibrarySection>(section: Section, enabled = true) {
  const { session } = useAuth()
  const user = session?.user.id
  return useQuery({ ...libraryOptions(user, section), enabled: Boolean(user) && enabled })
}
export function useRecentHistory(enabled: boolean) {
  const { session, pending } = useAuth()
  const user = session?.user.id
  return useQuery({
    queryKey: [...historyKey(user), 'recent'],
    queryFn: async () =>
      user
        ? (await loadHistory(user, recentHistorySize)).items
        : readLocalHistory().slice(0, recentHistorySize),
    enabled: enabled && !pending,
    staleTime: 30000,
  })
}
export function useListeningHistory() {
  const { session, pending } = useAuth()
  const user = session?.user.id
  return useInfiniteQuery({
    queryKey: [...historyKey(user), 'pages'],
    initialPageParam: null as HistoryCursor | null,
    queryFn: async ({ pageParam }): Promise<HistoryPage> =>
      user ? loadHistory(user, historyPageSize, pageParam) : { items: readLocalHistory() },
    getNextPageParam: (page) => page.next,
    enabled: !pending,
    staleTime: 30000,
  })
}
export function useLibrary() {
  const { session } = useAuth()
  const user = session?.user.id
  const navigate = useNavigate()
  const location = useLocation()
  const client = useQueryClient()
  const likesKey = libraryKey(user, 'likes')
  const notify = useUi.getState().notify
  const signIn = () => {
    notify('Sign in to save music to your library.')
    navigate('/login', { state: { from: location.pathname + location.search } })
  }
  const refresh = (section: LibrarySection) =>
    client.invalidateQueries({ queryKey: libraryKey(user, section) })
  const refreshHistory = () => client.invalidateQueries({ queryKey: historyKey(user) })
  const likeMutation = useMutation({
    scope: { id: 'like-' + user },
    mutationFn: ({ track, liked }: { track: Track; liked: boolean }) => writeLike(user!, track, liked),
    onMutate: async ({ track, liked }) => {
      await client.cancelQueries({ queryKey: likesKey })
      client.setQueryData<Track[]>(likesKey, (old = []) => {
        const remaining = old.filter((t) => t.id !== track.id)
        return liked ? [track, ...remaining] : remaining
      })
    },
    onError: (_error, { track, liked }) => {
      client.setQueryData<Track[]>(likesKey, (old = []) => {
        const remaining = old.filter((t) => t.id !== track.id)
        return liked ? remaining : [track, ...remaining]
      })
      notify('Could not update Liked Songs.')
    },
    onSettled: () => {
      if (client.isMutating({ mutationKey: ['like', user] }) === 1) void refresh('likes')
    },
    mutationKey: ['like', user],
  })
  const playlistMutation = useMutation({
    scope: { id: 'playlist-track-' + user },
    mutationKey: ['playlist-track', user],
    mutationFn: ({ id, track, add }: { id: string; track: Track; add: boolean }) =>
      writePlaylistTrack(id, track, add),
    onMutate: async ({ id, track, add }) => {
      const key = playlistKey(id, user)
      await client.cancelQueries({ queryKey: key })
      const before = client.getQueryData<PlaylistDetail>(key)
      const existing = before?.tracks.findIndex((t) => t.id === track.id)
      client.setQueryData<PlaylistDetail>(key, (old) => {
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
        client.setQueryData<PlaylistDetail>(playlistKey(id, user), (old) => {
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
      void client.invalidateQueries({ queryKey: playlistKey(id, user) })
      void refresh('playlists')
    },
  })
  function toggleLike(track: Track) {
    if (!user) {
      signIn()
      return
    }
    const toggle = () =>
      likeMutation.mutate({
        track,
        liked: !client.getQueryData<Track[]>(likesKey)?.some((t) => t.id === track.id),
      })
    if (client.getQueryData(likesKey)) toggle()
    else
      void client
        .ensureQueryData(libraryOptions(user, 'likes'))
        .then(toggle)
        .catch(() => {
          notify('Could not load Liked Songs.')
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
      const section = kind === 'artist' ? 'artists' : 'albums'
      const collection = await client.ensureQueryData(libraryOptions(user, section))
      const active = collection.some((item) => item.id === value.id)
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
      await refresh(section)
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
    await refresh('playlists')
    notify('Playlist created.')
    return data as Playlist
  }
  async function reorder(id: string, tracks: Track[]) {
    const key = playlistKey(id, user)
    const before = client.getQueryData<PlaylistDetail>(key)
    client.setQueryData<PlaylistDetail>(key, (old) => (old ? { ...old, tracks } : old))
    try {
      check(
        (await database().rpc('reorder_playlist', { p_id: id, order_ids: tracks.map((t) => t.id) }))
          .error,
      )
    } catch {
      client.setQueryData(key, before)
      notify('Could not reorder this playlist.')
    } finally {
      void client.invalidateQueries({ queryKey: key })
      void refresh('playlists')
    }
  }
  function listened(track: Track, elapsed: number) {
    if (user) {
      void recordHistory(track, elapsed)
        .then(refreshHistory)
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
      void refreshHistory()
    } catch {
      /* browser storage is unavailable */
    }
  }
  async function clearHistory() {
    if (user) check((await database().from('listening_history').delete().eq('user_id', user)).error)
    else localStorage.removeItem(localHistoryKey)
    await client.resetQueries({ queryKey: historyKey(user) })
    notify('Listening history cleared.')
  }
  return {
    user,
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
    const refreshPlaylist = (id: unknown) => {
      void client.invalidateQueries({
        queryKey: typeof id === 'string' ? playlistKey(id, user) : ['playlist'],
      })
    }
    const channel = db
      .channel('playlists:' + user)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'playlists', filter: 'owner_id=eq.' + user },
        (event) => {
          const row: Record<string, unknown> = event.eventType === 'DELETE' ? event.old : event.new
          void client.invalidateQueries({ queryKey: libraryKey(user, 'playlists') })
          refreshPlaylist(row.id)
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'playlist_tracks' }, (event) => {
        const row: Record<string, unknown> = event.eventType === 'DELETE' ? event.old : event.new
        refreshPlaylist(row.playlist_id)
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
