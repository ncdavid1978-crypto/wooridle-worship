import { createClient } from '@supabase/supabase-js'

const rawSupabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const supabaseUrl = rawSupabaseUrl
  .replace(/\/rest\/v1\/?$/i, '')
  .replace(/\/+$/, '')
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

// Safe in-tab sequential lock that avoids iPadOS Safari's orphaned navigator.locks bug on page refresh
const lockChains = new Map()
async function safeInTabLock(name, _acquireTimeout, fn) {
  const prev = lockChains.get(name) || Promise.resolve()
  let release
  const next = new Promise((resolve) => {
    release = resolve
  })
  const queued = prev.then(() => next)
  lockChains.set(name, queued)
  await prev
  try {
    return await fn()
  } finally {
    release()
    if (lockChains.get(name) === queued) {
      lockChains.delete(name)
    }
  }
}

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
        lock: safeInTabLock,
      },
    })
  : null

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '')

export function buildApiUrl(path) {
  if (!path) return API_BASE_URL
  if (/^https?:\/\//i.test(path)) return path
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}
