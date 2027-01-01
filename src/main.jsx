import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ProjectorOutputPage from './components/ProjectorOutputPage.jsx'
import { initPaddleForTransactionLink } from './utils/entitlement.js'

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

  // Paddle 결제 링크(?_ptxn=txn_...)로 들어오면 앱 로드 시 Paddle.js를 초기화해 결제창을 자동으로 연다.
  initPaddleForTransactionLink()
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isProjectorMode ? <ProjectorOutputPage roomKey={projectorRoom} /> : <App />}
  </StrictMode>
)
