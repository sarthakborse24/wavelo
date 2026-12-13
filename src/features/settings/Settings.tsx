import { useEffect, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { LogOut, Moon, Sun, Trash2, Upload, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Avatar, Button, Modal, Shelf, Skeleton } from '@/components/ui'
import { Gate } from '@/features/library/Library'
import { clean, safeUrl } from '@/lib/format'
import { useAuth } from '@/services/supabase/auth'
import { check, database, supabase } from '@/services/supabase/client'
import { uploadImage } from '@/services/supabase/library'
import { useLibrary, useLibraryData } from '@/services/supabase/useLibrary'
import { useUi } from '@/stores/ui'

export async function savePreferences(user?: string) {
  if (!user || !supabase) return
  const { theme, quality, crossfade } = useUi.getState()
  check(
    (
      await supabase
        .from('user_settings')
        .upsert({ user_id: user, theme, audio_quality: quality, crossfade_seconds: crossfade })
    ).error,
  )
}
export function useSyncPreferences() {
  const { session } = useAuth()
  const user = session?.user.id
  const { data } = useQuery({
    queryKey: ['settings', user],
    enabled: Boolean(user),
    staleTime: Infinity,
    queryFn: async () => {
      const { data, error } = await database()
        .from('user_settings')
        .select('theme,audio_quality,crossfade_seconds')
        .eq('user_id', user!)
        .maybeSingle()
      check(error)
      return data as {
        theme: 'dark' | 'light'
        audio_quality: 'standard' | 'high'
        crossfade_seconds: number
      } | null
    },
  })
  useEffect(() => {
    if (!data) return
    useUi.getState().setTheme(data.theme)
    useUi.getState().setAudio(data.audio_quality, data.crossfade_seconds)
  }, [data])
}
export async function changeTheme(theme: 'dark' | 'light', user?: string) {
  useUi.getState().setTheme(theme)
  try {
    await savePreferences(user)
  } catch {
    useUi.getState().notify('Theme updated on this device. Sync is unavailable.')
  }
}
export function Profile() {
  const { pending, session } = useAuth()
  const library = useLibrary()
  const profile = useLibraryData('profile')
  const who = profile.data
  const [name, setName] = useState(''),
    [image, setImage] = useState<File>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  useEffect(() => {
    setName(who?.display_name || '')
  }, [who?.display_name])
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!library.user) return
    if (!clean(name, 70)) {
      setError('Enter a display name.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const avatar = image
        ? await uploadImage('avatars', library.user, image, 'profile')
        : who?.avatar_url
      check(
        (
          await database()
            .from('profiles')
            .update({ display_name: clean(name, 70), avatar_url: avatar })
            .eq('id', library.user)
        ).error,
      )
      setImage(undefined)
      await library.refresh('profile')
      useUi.getState().notify('Profile updated.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the profile.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="page-intro">
        <h1>Profile</h1>
        <p>Manage your display name and avatar.</p>
      </div>
      {pending || (library.user && profile.isPending) ? (
        <Skeleton className="h-60" />
      ) : !library.user ? (
        <Gate title="Set up your profile" description="Sign in to manage your account details." />
      ) : (
        <section className="settings-card">
          <div className="profile-details">
            <Avatar src={safeUrl(who?.avatar_url)} name={who?.display_name || 'Listener'} />
            <div>
              <h2>{who?.display_name || 'Your profile'}</h2>
              <p>{session?.user.email}</p>
            </div>
          </div>
          <form className="form-stack" onSubmit={(e) => void save(e)}>
            <label className="field">
              <UserRound size={15} /> Display name
              <input maxLength={70} required value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="field">
              <Upload size={15} /> Upload avatar
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setImage(e.target.files?.[0])}
              />
            </label>
            {error && (
              <p role="alert" className="error-text">
                {error}
              </p>
            )}
            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save profile'}
            </Button>
          </form>
        </section>
      )}
      <Link className="button button-secondary mt-4" to="/settings">
        Open settings
      </Link>
    </>
  )
}
export function Settings() {
  const { session } = useAuth()
  const user = session?.user.id
  const theme = useUi((s) => s.theme),
    quality = useUi((s) => s.quality),
    crossfade = useUi((s) => s.crossfade)
  const [confirm, setConfirm] = useState(false),
    [deleting, setDeleting] = useState(false),
    [error, setError] = useState('')
  const navigate = useNavigate()
  const notify = useUi.getState().notify
  async function audio(nextQuality: typeof quality, nextFade: number) {
    useUi.getState().setAudio(nextQuality, nextFade)
    try {
      await savePreferences(user)
    } catch {
      notify('Audio settings saved on this device. Sync is unavailable.')
    }
  }
  async function destroy() {
    if (!user) return
    setDeleting(true)
    setError('')
    const db = database()
    try {
      for (const bucket of ['avatars', 'playlist-covers']) {
        const storage = db.storage.from(bucket)
        for (;;) {
          const objects = await storage.list(user, { limit: 100 })
          check(objects.error)
          if (!objects.data?.length) break
          check((await storage.remove(objects.data.map((item) => user + '/' + item.name))).error)
        }
      }
      check((await db.rpc('delete_my_account')).error)
      await db.auth.signOut({ scope: 'local' })
      navigate('/', { replace: true })
      notify('Account deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete the account.')
    } finally {
      setDeleting(false)
    }
  }
  async function signOut() {
    try {
      check((await database().auth.signOut()).error)
      navigate('/')
      notify('Signed out.')
    } catch {
      notify('Could not sign out.')
    }
  }
  return (
    <>
      <div className="page-intro">
        <h1>Settings</h1>
        <p>Make playback and appearance work for you.</p>
      </div>
      <Shelf title="Appearance">
        <div className="settings-card">
          <div className="inline-row">
            <Button
              variant={theme === 'dark' ? 'primary' : 'secondary'}
              aria-pressed={theme === 'dark'}
              onClick={() => void changeTheme('dark', user)}
            >
              <Moon size={17} /> Dark
            </Button>
            <Button
              variant={theme === 'light' ? 'primary' : 'secondary'}
              aria-pressed={theme === 'light'}
              onClick={() => void changeTheme('light', user)}
            >
              <Sun size={17} /> Light
            </Button>
          </div>
        </div>
      </Shelf>
      <Shelf title="Playback">
        <div className="settings-card form-stack">
          <label className="field">
            Audio quality
            <select
              value={quality}
              onChange={(e) => void audio(e.target.value as typeof quality, crossfade)}
            >
              <option value="standard">Standard</option>
              <option value="high">High</option>
            </select>
            <span className="field-help">Applies to Jamendo streams with selectable quality.</span>
          </label>
          <label className="inline-row">
            <input
              type="checkbox"
              checked={crossfade > 0}
              onChange={(e) => void audio(quality, e.target.checked ? 4 : 0)}
            />{' '}
            Fade between tracks
          </label>
          {crossfade > 0 && (
            <label className="field">
              Fade duration
              <select value={crossfade} onChange={(e) => void audio(quality, +e.target.value)}>
                {[2, 4, 6, 8, 10, 12].map((value) => (
                  <option key={value} value={value}>
                    {value} seconds
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button variant="secondary" onClick={() => useUi.getState().showShortcuts(true)}>
            Keyboard shortcuts
          </Button>
        </div>
      </Shelf>
      <Shelf title="Account">
        <div className="settings-card inline-row">
          {user ? (
            <>
              <Link className="button button-secondary" to="/profile">
                Edit profile
              </Link>
              <Button variant="secondary" onClick={() => void signOut()}>
                <LogOut size={16} /> Sign out
              </Button>
              <Button variant="ghost" onClick={() => setConfirm(true)}>
                <Trash2 size={16} /> Delete account
              </Button>
            </>
          ) : (
            <Link className="button button-primary" to="/login">
              Sign in
            </Link>
          )}
        </div>
      </Shelf>
      {confirm && (
        <Modal
          title="Delete your account?"
          onClose={() => {
            if (!deleting) setConfirm(false)
          }}
        >
          <p>
            Your account, playlists, saved music, history, and uploaded images will be permanently
            deleted.
          </p>
          {error && (
            <p role="alert" className="error-text">
              {error}
            </p>
          )}
          <Button disabled={deleting} onClick={() => void destroy()}>
            {deleting ? 'Deleting…' : 'Delete account'}
          </Button>
        </Modal>
      )}
    </>
  )
}
