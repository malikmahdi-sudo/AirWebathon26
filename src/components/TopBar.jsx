import { useEffect, useRef, useState } from 'react'
import { ChevronRight, Menu, PanelLeft, RotateCcw, Users } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Link, useNavigate } from 'react-router-dom'
import { useAccount } from '../context/AccountContext'
import { roleLabels } from './Sidebar'
import { isSupabaseConfigured, sampleKey } from '../lib/supabase'

export function TopBar({ title, openNav, clearSelection }) {
  const { profile, profiles, data, switchProfile, resetDemoData, busy, mode, error } = useApp()
  const {account,signOut}=useAccount()
  const navigate=useNavigate()
  const dialog = useRef(null)
  const [message, setMessage] = useState('')
  useEffect(() => { if (message) { const timer = setTimeout(() => setMessage(''), 3500); return () => clearTimeout(timer) } }, [message])
  function choose(id) { clearSelection(profiles.find(p => p.id === id)?.role); switchProfile(id) }
  async function reset() {
    try {
      await resetDemoData()
      clearSelection()
      dialog.current.close()
      setMessage('Demo data restored')
    } catch { /* The dialog displays the context error. */ }
  }
  return <header className="topbar">
    <button className="mobile-menu" aria-label="Open navigation" onClick={openNav}><Menu size={20}/></button>
    <div className="breadcrumb"><PanelLeft size={16}/>Workspace<ChevronRight size={13}/><strong>{title}</strong></div>
    <div className="top-controls">
      <label className="select-box"><Users size={15}/><select aria-label="Role Switcher" disabled={busy} value={profile.role} onChange={e => account ? navigate('/login?role='+e.target.value) : choose(profiles.find(p => p.role === e.target.value).id)}>
        {Object.entries(roleLabels).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></label>
      {account && profile.role==='organization' && <Link className="text-link" to="/login?role=organization">Switch department account</Link>}
      {!account && profile.role === 'organization' && <label className="organization-selector">Field account<select aria-label="Organization account" disabled={busy} value={profile.id} onChange={e => choose(e.target.value)}>
        {profiles.filter(p => p.role === 'organization').map(p => <option key={p.id} value={p.id}>{data.organizations.find(org => org.id === p.organization_id)?.name || p.full_name}</option>)}</select></label>}
      {!account && profile.role === 'citizen' && <select aria-label="Requester account" disabled={busy} value={profile.id} onChange={e => choose(e.target.value)}>
        {profiles.filter(p => p.role === 'citizen').map(p => <option key={p.id} value={p.id}>{p.full_name}</option>)}</select>}
      {!account && isSupabaseConfigured && <button onClick={()=>{try{sessionStorage.removeItem(sampleKey)}catch{/* Nothing to clear. */}navigate('/login')}}>Leave sample · Sign in</button>}
      {account ? <button onClick={async()=>{try{await signOut();navigate('/login',{replace:true})}catch(e){setMessage(e.message)}}}>Sign out</button> : <button className="reset" aria-label="Reset Demo Data" disabled={busy || !['live','local'].includes(mode)} onClick={() => dialog.current.showModal()}><RotateCcw size={15}/><span>Reset Demo Data</span></button>}
    </div>
    <dialog ref={dialog} aria-labelledby="reset-title" onCancel={e => { if (busy) e.preventDefault() }}>
      <h2 id="reset-title">Reset demo data?</h2><p>Restore the sample complaints, timelines and departments in this browser. This clears added reports, review decisions and department changes.</p>
      {error && <p role="alert">{error}</p>}
      <div className="actions"><button autoFocus disabled={busy} onClick={() => dialog.current.close()}>Cancel</button><button className="primary" disabled={busy} onClick={reset}>{busy ? 'Restoring…' : 'Restore demo data'}</button></div>
    </dialog>
    {message && <div className="toast" role="status">{message}</div>}
  </header>
}
