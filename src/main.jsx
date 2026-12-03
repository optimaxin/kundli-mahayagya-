import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App.jsx'
import { LangProvider } from './lib/lang.jsx'

// The app uses hash routes (/#/register), so the QR/ticket links keep working. A visitor who opens the plain
// path of an event page (https://site/events/12-december-2026, e.g. from a shared link) is sent to its hash route.
if (/^\/events\/[a-z0-9-]+\/?$/.test(location.pathname) && !location.hash) {
  location.replace(`/#${location.pathname.replace(/\/$/, '')}${location.search}`)
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LangProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </LangProvider>
  </StrictMode>
)
