import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, AudioLines } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Button, Logo } from '@/components/ui'
import { appName } from '@/config'
import { clean } from '@/lib/format'
import { useAuth } from '@/services/supabase/auth'
import { accountsConfigured, check, initializeDatabase } from '@/services/supabase/client'

const messages = {
  login: { title: 'Welcome back', copy: 'Sign in to your library and pick up where you left off.' },
  signup: {
    title: 'Create an account',
    copy: 'Save your favorites, build playlists, and sync across devices.',
  },
  reset: { title: 'Reset your password', copy: 'We’ll email you a link to choose a new password.' },
}
export default function AuthPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const { session, recovery } = useAuth()
  const mode =
    location.pathname === '/signup'
      ? 'signup'
      : location.pathname === '/reset-password'
        ? 'reset'
        : 'login'
  const changePassword = mode === 'reset' && recovery
  const requestedFrom = location.state?.from
  const from =
    typeof requestedFrom === 'string' &&
    requestedFrom.startsWith('/') &&
    !requestedFrom.startsWith('//') &&
    !requestedFrom.includes('\\')
      ? requestedFrom
      : '/'
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [name, setName] = useState('')
  const [message, setMessage] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    if (session && mode !== 'reset' && !recovery) navigate(from, { replace: true })
  }, [session, mode, from, recovery, navigate])
  useEffect(() => {
    setMessage('')
    setError('')
    setPassword('')
  }, [mode])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!accountsConfigured) {
      setError('Account sign-in is unavailable. You can still browse and play music.')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const supabase = await initializeDatabase()
      if (!supabase) throw new Error('Account sign-in is unavailable.')
      if (changePassword) {
        check((await supabase.auth.updateUser({ password })).error)
        navigate('/settings', { replace: true })
      } else if (mode === 'reset') {
        check(
          (
            await supabase.auth.resetPasswordForEmail(email.trim(), {
              redirectTo: locationOrigin() + '/reset-password',
            })
          ).error,
        )
        setMessage('If that email has an account, a reset link is on its way.')
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: clean(name, 70) }, emailRedirectTo: locationOrigin() + from },
        })
        check(error)
        if (!data.session) setMessage('Check your email to confirm your account.')
      } else check((await supabase.auth.signInWithPassword({ email: email.trim(), password })).error)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }
  async function google() {
    if (!accountsConfigured) {
      setError('Google sign-in is unavailable. You can still browse as a guest.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const supabase = await initializeDatabase()
      if (!supabase) throw new Error('Google sign-in is unavailable.')
      check(
        (
          await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: { redirectTo: locationOrigin() + from },
          })
        ).error,
      )
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Google sign-in is unavailable.')
      setBusy(false)
    }
  }
  const copy = messages[mode]
  return (
    <main className="auth-layout">
      <aside className="auth-art">
        <Link to="/" className="brand">
          <Logo />
          {appName}.
        </Link>
        <div>
          <AudioLines size={32} />
          <h2>
            Find your
            <br />
            frequency.
          </h2>
          <p>Independent music, on your wavelength.</p>
        </div>
      </aside>
      <div className="auth-content">
        <Link to="/" className="auth-back">
          <ArrowLeft size={16} /> Browse music
        </Link>
        <section className="auth-form">
          <h1>{changePassword ? 'Choose a new password' : copy.title}</h1>
          <p>{changePassword ? 'Use at least eight characters.' : copy.copy}</p>
          {mode !== 'reset' && (
            <Button
              className="google-button"
              variant="secondary"
              onClick={() => void google()}
              disabled={busy}
            >
              <span aria-hidden="true">G</span> Continue with Google
            </Button>
          )}
          <form className="form-stack" onSubmit={(event) => void submit(event)}>
            {mode === 'signup' && (
              <label className="field">
                Display name
                <input
                  autoComplete="name"
                  value={name}
                  maxLength={70}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </label>
            )}
            {!changePassword && (
              <label className="field">
                Email address
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  maxLength={254}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </label>
            )}
            {(mode !== 'reset' || changePassword) && (
              <label className="field">
                Password
                <input
                  type="password"
                  minLength={mode === 'login' ? 1 : 8}
                  maxLength={128}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
            )}
            {mode === 'login' && (
              <Link to="/reset-password" className="link-button">
                Forgot password?
              </Link>
            )}
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            {message && <p role="status">{message}</p>}
            <Button type="submit" disabled={busy}>
              {busy
                ? 'Working…'
                : changePassword
                  ? 'Save password'
                  : mode === 'reset'
                    ? 'Send reset link'
                    : mode === 'signup'
                      ? 'Create account'
                      : 'Sign in'}
            </Button>
          </form>
          <p className="auth-switch">
            {mode === 'login' ? (
              <>
                New here?{' '}
                <Link to="/signup" state={{ from }} className="link-button">
                  Create an account
                </Link>
              </>
            ) : (
              <Link to="/login" state={{ from }} className="link-button">
                Back to sign in
              </Link>
            )}
          </p>
          {!accountsConfigured && (
            <p className="section-note">
              Guest listening is available while account services are offline.
            </p>
          )}
        </section>
      </div>
    </main>
  )
}
function locationOrigin() {
  return window.location.origin
}
