import type { SupabaseClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const accountsConfigured = Boolean(url && key)
export const authStorageKey = (() => {
  if (!accountsConfigured) return undefined
  try {
    // Keep the key used by Supabase for sessions already saved on this device.
    return `sb-${new URL(url).hostname.split('.')[0]}-auth-token`
  } catch {
    return undefined
  }
})()
export let supabase: SupabaseClient | null = null
let initializing: Promise<SupabaseClient> | undefined
export function initializeDatabase() {
  if (!accountsConfigured) return Promise.resolve(null)
  initializing ??= import('@supabase/supabase-js')
    .then(
      ({ createClient }) =>
        (supabase = createClient(url, key, { auth: { storageKey: authStorageKey } })),
    )
    .catch((error: unknown) => {
      initializing = undefined
      throw error
    })
  return initializing
}
export function database() {
  if (!supabase) throw new Error('Account features require a configured Supabase project.')
  return supabase
}
export function check(error: { message: string } | null | undefined) {
  if (error) throw new Error(error.message)
}
