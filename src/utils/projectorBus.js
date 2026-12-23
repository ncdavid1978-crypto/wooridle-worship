// Dual-Monitor & Cross-Device Broadcast Lyrics Projector Bus
// Uses BroadcastChannel (<5ms same-PC) + localStorage (instant hydration & fallback) + Supabase Realtime (cross-PC/OBS)

import { isSupabaseConfigured, supabase } from './supabaseClient'

const STORAGE_PREFIX = 'wooridle_projector_state_v1_'

export const PROJECTOR_THEMES = [
  { id: 'black', label: '순수 검정' },
  { id: 'worship-dark', label: '예배 네이비' },
  { id: 'lower-third', label: '하단 자막' },
  { id: 'chroma', label: 'OBS 크로마키' },
]

export function normalizeProjectorRoom(raw = '') {
  return String(raw || 'default')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64) || 'default'
}

export function buildProjectorUrl(roomKey = 'default') {
  const safeRoom = normalizeProjectorRoom(roomKey)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/?projector=1&room=${encodeURIComponent(safeRoom)}`
}

export function readStoredProjectorState(roomKey = 'default') {
  const key = `${STORAGE_PREFIX}${normalizeProjectorRoom(roomKey)}`
  try {
    const raw = window.localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function createProjectorSender(roomKey = 'default') {
  const safeRoom = normalizeProjectorRoom(roomKey)
  const channelName = `worshipbook-projector:${safeRoom}`
  const storageKey = `${STORAGE_PREFIX}${safeRoom}`
  let bc = null
  let sbChannel = null
  let disposed = false

  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    try {
      bc = new window.BroadcastChannel(channelName)
    } catch {
      bc = null
    }
  }

  if (isSupabaseConfigured && supabase && typeof supabase.channel === 'function') {
    try {
      sbChannel = supabase.channel(channelName, {
        config: { broadcast: { self: false } },
      })
      sbChannel.subscribe()
    } catch {
      sbChannel = null
    }
  }

  return {
    publish(state) {
      if (disposed || !state) return
      const payload = {
        ...state,
        roomKey: safeRoom,
        ts: Date.now(),
      }
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(payload))
      } catch {
        // ignore quota errors
      }
      if (bc) {
        try {
          bc.postMessage({ type: 'PROJECTOR_STATE', payload })
        } catch {
          // ignore
        }
      }
      if (sbChannel) {
        sbChannel
          .send({
            type: 'broadcast',
            event: 'projector',
            payload,
          })
          .catch(() => {})
      }
    },
    onPingRequest(cb) {
      if (!bc) return
      bc.onmessage = (evt) => {
        if (evt?.data?.type === 'PROJECTOR_HELLO') cb?.()
      }
    },
    dispose() {
      disposed = true
      if (bc) {
        try {
          bc.close()
        } catch {
          // ignore
        }
        bc = null
      }
      if (sbChannel && supabase) {
        try {
          supabase.removeChannel(sbChannel)
        } catch {
          // ignore
        }
        sbChannel = null
      }
    },
  }
}

export function createProjectorReceiver(roomKey = 'default', onState) {
  const safeRoom = normalizeProjectorRoom(roomKey)
  const channelName = `worshipbook-projector:${safeRoom}`
  const storageKey = `${STORAGE_PREFIX}${safeRoom}`
  let bc = null
  let sbChannel = null
  let disposed = false
  let lastTs = 0

  const deliver = (payload) => {
    if (disposed || !payload || typeof payload !== 'object') return
    const ts = Number(payload.ts) || 0
    if (ts && ts < lastTs) return
    if (ts) lastTs = ts
    onState?.(payload)
  }

  // 1. Immediate hydration from localStorage
  const initial = readStoredProjectorState(safeRoom)
  if (initial) deliver(initial)

  // 2. Same-PC BroadcastChannel
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    try {
      bc = new window.BroadcastChannel(channelName)
      bc.onmessage = (evt) => {
        if (evt?.data?.type === 'PROJECTOR_STATE') {
          deliver(evt.data.payload)
        }
      }
      bc.postMessage({ type: 'PROJECTOR_HELLO', roomKey: safeRoom })
    } catch {
      bc = null
    }
  }

  // 3. Same-origin storage event fallback
  const onStorage = (e) => {
    if (e.key !== storageKey || !e.newValue) return
    try {
      deliver(JSON.parse(e.newValue))
    } catch {
      // ignore
    }
  }
  window.addEventListener('storage', onStorage)

  // 4. Cross-PC Supabase Realtime Broadcast (works for OBS / second computer)
  if (isSupabaseConfigured && supabase && typeof supabase.channel === 'function') {
    try {
      sbChannel = supabase.channel(channelName, {
        config: { broadcast: { self: false } },
      })
      sbChannel
        .on('broadcast', { event: 'projector' }, ({ payload }) => {
          deliver(payload)
        })
        .subscribe()
    } catch {
      sbChannel = null
    }
  }

  return () => {
    disposed = true
    window.removeEventListener('storage', onStorage)
    if (bc) {
      try {
        bc.close()
      } catch {
        // ignore
      }
    }
    if (sbChannel && supabase) {
      try {
        supabase.removeChannel(sbChannel)
      } catch {
        // ignore
      }
    }
  }
}
