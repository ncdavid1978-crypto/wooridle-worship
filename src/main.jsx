import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ProjectorOutputPage from './components/ProjectorOutputPage.jsx'

const urlParams =
  typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
const isProjectorMode = urlParams?.get('projector') === '1'
const projectorRoom = urlParams?.get('room') || 'default'

if (typeof window !== 'undefined' && !isProjectorMode) {
  window.__wooridleDeferredInstallPrompt = null
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    window.__wooridleDeferredInstallPrompt = e
    window.dispatchEvent(new CustomEvent('wooridle-install-ready'))
  })

  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    })
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isProjectorMode ? <ProjectorOutputPage roomKey={projectorRoom} /> : <App />}
  </StrictMode>
)
