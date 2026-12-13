import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useLocation } from 'react-router-dom'
import { accountsConfigured, authStorageKey, initializeDatabase } from './client'

export const isAuthPath = (path: string) => ['/login', '/signup', '/reset-password'].includes(path)
function hasStoredSession() {
  try {
    return Boolean(authStorageKey && localStorage.getItem(authStorageKey))
  } catch {
    return false
  }
}

const AuthContext = createContext<{ session: Session | null; pending: boolean; recovery: boolean }>({
  session: null,
  pending: false,
  recovery: false,
})
export function AuthProvider({ children }: { children: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  const fragment = new URLSearchParams(hash.slice(1))
  const [requested, setRequested] = useState(hasStoredSession)
  const needsAuth =
    accountsConfigured &&
    (requested ||
      isAuthPath(pathname) ||
      fragment.has('access_token') ||
      fragment.has('error_description') ||
      new URLSearchParams(search).has('code'))
  const [session, setSession] = useState<Session | null>(null)
  const [pending, setPending] = useState(true)
  const [recovery, setRecovery] = useState(() => fragment.get('type') === 'recovery')
  useEffect(() => {
    if (needsAuth || !authStorageKey) return
    const onStorage = (event: StorageEvent) => {
      if (event.key === authStorageKey && event.newValue) setRequested(true)
    }
    window.addEventListener('storage', onStorage)
    if (hasStoredSession()) setRequested(true)
    return () => window.removeEventListener('storage', onStorage)
  }, [needsAuth])
  useEffect(() => {
    if (!needsAuth) return
    setRequested(true)
    let disposed = false
    let stop: (() => void) | undefined
    void initializeDatabase()
      .then((client) => {
        if (disposed) return
        if (!client) {
          setPending(false)
          return
        }
        const {
          data: { subscription },
        } = client.auth.onAuthStateChange((event, next) => {
          if (disposed) return
          if (event === 'PASSWORD_RECOVERY') setRecovery(true)
          if (event === 'SIGNED_OUT' || event === 'USER_UPDATED') setRecovery(false)
          setSession(next)
          setPending(false)
        })
        stop = () => subscription.unsubscribe()
      })
      .catch(() => {
        if (!disposed) setPending(false)
      })
    return () => {
      disposed = true
      stop?.()
    }
  }, [needsAuth])
  return (
    <AuthContext.Provider value={{ session, pending: needsAuth && pending, recovery }}>
      {children}
    </AuthContext.Provider>
  )
}
export const useAuth = () => useContext(AuthContext)
