import { AppProvider } from './context/AppContext'
import App from './App'
import { AccountProvider, useAccount } from './context/AccountContext'
import { AuthPage } from './pages/public/AuthPage'
import { useLocation, Link, Navigate } from 'react-router-dom'
import { isSupabaseConfigured, sampleChosen, sampleKey } from './lib/supabase'

export default function PortalApp({ entryRole }) {
  return <AccountProvider><PortalEntry entryRole={entryRole}/></AccountProvider>
}
function PortalEntry({entryRole}) {
  const {pathname,search}=useLocation()
  const {account,ready,error,retry}=useAccount()
  if (new URLSearchParams(search).get('sample')==='1') {
    try { sessionStorage.setItem(sampleKey,'1') } catch { /* The sample still opens for this visit. */ }
    return <Navigate to={pathname} replace/>
  }
  if(!ready) return <main role="status">Opening workspace…</main>
  if (pathname==='/login' || pathname==='/register') return <AuthPage key={pathname} register={pathname==='/register'}/>
  if(error) return <main className="public-main"><p role="alert">{error}</p><button onClick={retry}>Retry connection</button> <Link to="/login">Account sign-in</Link></main>
  // With Supabase configured, a portal is a signed-in workspace. The sample workspace is an
  // explicit opt-in that keeps all of its data in this browser.
  if (isSupabaseConfigured && !account && !sampleChosen()) return <Navigate to={'/login'+(entryRole ? '?role='+entryRole : '')} replace/>
  return <AppProvider entryRole={entryRole}><App/></AppProvider>
}
