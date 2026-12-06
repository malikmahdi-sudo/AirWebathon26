import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PublicHeader } from './PublicPages'
import { demoProfiles } from '../../data/seedData'
import { rehearsalPassword, useAccount } from '../../context/AccountContext'
import { isSupabaseConfigured, sampleKey } from '../../lib/supabase'
import { roleLabels } from '../../components/Sidebar'

export function AuthPage({register}) {
  const {account,authenticate,signOut,error:sessionError}=useAccount()
  const [params]=useSearchParams()
  const target=roleLabels[params.get('role')]
  const navigate=useNavigate()
  const [local,setLocal]=useState(!isSupabaseConfigured || Boolean(account?.local))
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  async function submit(e) {
    e.preventDefault()
    const fields=Object.fromEntries(new FormData(e.currentTarget))
    if(register && !fields.fullName.trim()){setError('Enter your full name.');return}
    setBusy(true);setError('');setMessage('')
    try {
      const profile=await authenticate({...fields,register,local})
      if(profile) navigate('/portal/'+profile.role,{replace:true})
      else setMessage('Check your email to confirm your account, then log in.')
    } catch (failure) {setError(failure.message)} finally {setBusy(false)}
  }
  return <div className="public-site"><PublicHeader/><main className="public-main account-page">
    <div className="eyebrow"><span/>WORKSPACE ACCESS</div><h1>{register?'Create a requester account':'Log in'}</h1>
    <p>{register?'Track your reports, answer questions and view verified repairs.':target?'Use the credentials for your '+target+' account.':'Use your citizen, operations or department account.'}</p>
    {account && <div className="action-banner"><p>Signed in as {account.profile.full_name} · {roleLabels[account.profile.role]}</p><Link className="text-link" to={'/portal/'+account.profile.role}>Open workspace</Link> <button onClick={async()=>{try{await signOut()}catch(e){setError(e.message)}}}>Sign out</button></div>}
    <form className="panel intake" onSubmit={submit}><fieldset disabled={busy} className="intake-fields">
      {register && <label>Full name<input name="fullName" autoComplete="name" maxLength={100} required/></label>}
      <label>Email<input name="email" type="email" required autoComplete="email"/></label>
      <label>Password<input name="password" type="password" autoComplete={register?'new-password':'current-password'} minLength={register?8:1} required/>{register && <small>Use at least 8 characters.</small>}</label>
      {isSupabaseConfigured && !account && <label>Account storage<select value={local?'local':'live'} onChange={e=>setLocal(e.target.value==='local')}><option value="live">Supabase workspace</option><option value="local">Browser-local rehearsal</option></select></label>}
      {local && <small>Browser-local accounts and reports are available only in this browser.</small>}
      {(error || sessionError) && <p role="alert">{error || sessionError}</p>}{message && <p role="status">{message}</p>}
      <button className="primary">{busy?'Please wait…':register?'Create account':'Log in'}</button></fieldset></form>
    {local && !register && <details className="local-logins"><summary>Browser-local rehearsal logins</summary><p>Use password <code>{rehearsalPassword}</code> with any sample account below. Use fictional reports in this shared browser rehearsal.</p><ul>{demoProfiles.map(p=><li key={p.id}>{p.full_name} · {roleLabels[p.role]}<br/>{p.email}</li>)}</ul></details>}
    <Link className="text-link" to={register?'/login':'/register'}>{register?'Already registered? Log in':'Register a citizen account'}</Link>
    {isSupabaseConfigured && !account && <p className="sample-entry">Just looking around? <button onClick={()=>{try{sessionStorage.setItem(sampleKey,'1')}catch{/* Opens for this visit. */}navigate('/portal/'+(params.get('role') in roleLabels ? params.get('role') : 'citizen'))}}>Explore the sample workspace</button><small>Fictional data, stored only in this browser. Switch roles freely; nothing reaches the live workspace.</small></p>}
    </main></div>
}
