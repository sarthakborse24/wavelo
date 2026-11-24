import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { accountsConfigured, initializeDatabase } from './client'
const AuthContext = createContext<{ session: Session | null; pending: boolean; recovery: boolean }>({
  session: null,
  pending: false,
  recovery: false,
})
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [pending, setPending] = useState(accountsConfigured)
  const [recovery, setRecovery] = useState(() => location.hash.includes('type=recovery'))
  useEffect(() => {
    if (!accountsConfigured) return
    let disposed = false
    let stop: (() => void) | undefined
    void initializeDatabase()
      .then((client) => {
        if (disposed || !client) return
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
  }, [])
  return <AuthContext.Provider value={{ session, pending, recovery }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
