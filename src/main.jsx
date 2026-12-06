import { createRoot } from 'react-dom/client'
import { lazy, Suspense } from 'react'
import { BrowserRouter, useLocation } from 'react-router-dom'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/jetbrains-mono/wght.css'
import './index.css'
import { About, CommunityIssues, Landing } from './pages/public/PublicPages'

const PortalApp = lazy(() => import('./PortalApp'))
function Entry() {
  const { pathname } = useLocation()
  if (pathname === '/') return <Landing/>
  if (pathname === '/about') return <About/>
  if (pathname === '/community-issues') return <CommunityIssues/>
  const entryRole = /^\/portal\/(admin|citizen|organization)$/.exec(pathname)?.[1]
  return <Suspense fallback={<main role="status">Opening workspace…</main>}><PortalApp entryRole={entryRole}/></Suspense>
}

createRoot(document.getElementById('root')).render(<BrowserRouter><Entry/></BrowserRouter>)
