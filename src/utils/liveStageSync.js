// Real-time Leader Follow / Stage Sync (인도자 따라가기)
// Uses Supabase Realtime Broadcast + Presence (zero SQL migration) with local BroadcastChannel fallback

import { isSupabaseConfigured, supabase } from './supabaseClient'

export const LIVE_STAGE_CUES = [
  '후렴 반복',
  '브릿지',
  '1절부터',
  '조용히(기도)',
  '엔딩',
]

export function createStageSyncRoom({
  roomKey,
  clientId,
  displayName = '팀원',
  role = 'follow', // 'leader' | 'follow'
  onStateReceived,
  onSyncRequest,
  onPeersChange,
}) {
  if (!roomKey) {
    return {
      broadcastState: () => {},
      requestSync: () => {},
      dispose: () => {},
    }
  }

  const channelName = `worshipbook-stage:${String(roomKey).slice(0, 64)}`
  let disposed = false
  let sbChannel = null
  let localBc = null

  const handleIncoming = (payload) => {
    if (disposed || !payload || payload.senderId === clientId) return
    if (payload.kind === 'sync-request') {
      onSyncRequest?.(payload)
      return
    }
    if (payload.kind === 'stage-state') {
      onStateReceived?.(payload)
    }
  }

  // Local cross-tab BroadcastChannel (instant sync on same device / testing without Supabase)
  if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
    try {
      localBc = new window.BroadcastChannel(channelName)
      localBc.onmessage = (evt) => handleIncoming(evt?.data)
    } catch {
      localBc = null
    }
  }

  // Supabase Realtime Broadcast + Presence for cross-device church stage sync
  if (isSupabaseConfigured && supabase && typeof supabase.channel === 'function') {
    try {
      sbChannel = supabase.channel(channelName, {
        config: {
          broadcast: { self: false },
          presence: { key: clientId },
        },
      })

      sbChannel
        .on('broadcast', { event: 'stage' }, ({ payload }) => {
          handleIncoming(payload)
        })
        .on('presence', { event: 'sync' }, () => {
          if (disposed) return
          try {
            const state = sbChannel.presenceState() || {}
            const count = Object.keys(state).length
            onPeersChange?.(Math.max(1, count))
          } catch {
            // ignore
          }
        })
        .subscribe((status) => {
          if (disposed) return
          if (status === 'SUBSCRIBED') {
            sbChannel
              .track({
                clientId,
                name: displayName,
                role,
                joinedAt: Date.now(),
              })
              .catch(() => {})
            if (role === 'follow') {
              sendPayload({ kind: 'sync-request', senderId: clientId, ts: Date.now() })
            }
          }
        })
    } catch {
      sbChannel = null
    }
  }

  function sendPayload(payload) {
    if (disposed) return
    if (localBc) {
      try {
        localBc.postMessage(payload)
      } catch {
        // ignore
      }
    }
    if (sbChannel) {
      sbChannel
        .send({
          type: 'broadcast',
          event: 'stage',
          payload,
        })
        .catch(() => {})
    }
  }

  return {
    broadcastState({ songIndex, songId, songTitle, cue = '', leaderName = displayName }) {
      sendPayload({
        kind: 'stage-state',
        senderId: clientId,
        songIndex,
        songId,
        songTitle,
        cue,
        leaderName,
        ts: Date.now(),
      })
    },
    requestSync() {
      sendPayload({
        kind: 'sync-request',
        senderId: clientId,
        ts: Date.now(),
      })
    },
    dispose() {
      disposed = true
      if (localBc) {
        try {
          localBc.close()
        } catch {
          // ignore
        }
        localBc = null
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
