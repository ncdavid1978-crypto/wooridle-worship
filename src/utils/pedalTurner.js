// Bluetooth Page Turner Pedal (AirTurn, PageFlip, iRig BlueTurn, Donner, Lekato, M-VAVE)
// Maps all standard HID keyboard modes to prev/next worship sheet actions with bounce protection

const PEDAL_PREFS_KEY = 'wooridle_pedal_prefs_v1'

export function loadPedalPrefs() {
  try {
    const raw = window.localStorage.getItem(PEDAL_PREFS_KEY)
    if (!raw) return { enabled: true, swapped: false }
    const parsed = JSON.parse(raw)
    return {
      enabled: parsed?.enabled !== false,
      swapped: Boolean(parsed?.swapped),
    }
  } catch {
    return { enabled: true, swapped: false }
  }
}

export function savePedalPrefs(prefs) {
  try {
    window.localStorage.setItem(
      PEDAL_PREFS_KEY,
      JSON.stringify({
        enabled: prefs?.enabled !== false,
        swapped: Boolean(prefs?.swapped),
      })
    )
  } catch {
    // ignore storage errors
  }
}

/**
 * Classifies a KeyboardEvent from a Bluetooth foot pedal or keyboard.
 * Returns 'prev' | 'next' | '' (empty if not a page-turn key).
 */
export function resolvePageTurnKey(e, { swapped = false, allowArrowUpDown = true, allowSpace = true } = {}) {
  if (!e || e.metaKey || e.ctrlKey || e.altKey) return ''
  const tag = document.activeElement?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) {
    return ''
  }

  let dir = ''
  switch (e.key) {
    case 'ArrowLeft':
    case 'PageUp':
    case 'Backspace':
      dir = 'prev'
      break
    case 'ArrowRight':
    case 'PageDown':
      dir = 'next'
      break
    case 'ArrowUp':
      if (allowArrowUpDown) dir = 'prev'
      break
    case 'ArrowDown':
      if (allowArrowUpDown) dir = 'next'
      break
    case ' ':
    case 'Spacebar':
    case 'Enter':
      // Ignore Enter/Space when focused on a button so normal button clicks aren't hijacked
      if (allowSpace && tag !== 'BUTTON' && tag !== 'A') {
        dir = e.shiftKey ? 'prev' : 'next'
      }
      break
    default:
      return ''
  }

  if (!dir) return ''
  if (swapped) return dir === 'next' ? 'prev' : 'next'
  return dir
}
