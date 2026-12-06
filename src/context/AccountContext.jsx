import { createContext, useContext, useEffect, useState } from 'react'
import { demoProfiles } from '../data/seedData'
import { getClient, isSupabaseConfigured, rpc } from '../lib/supabase'

const AccountContext = createContext(null)
export const rehearsalPassword='Facility-demo-26'
const localUsers = 'resolveai.local.accounts'
const sessionKey = 'resolveai.local.session'
const readUsers = () => JSON.parse(localStorage.getItem(localUsers) || '[]')
const hex = bytes => Array.from(new Uint8Array(bytes), n=>n.toString(16).padStart(2,'0')).join('')
async function verifier(password,salt) {
  const key = await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits'])
  return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:310000,hash:'SHA-256'},key,256))
}
// Browser-local twin of the invitation claim in resolveai_account_profile (migration 006).
const localWorkspace = 'resolveai.local.workspace.v1'
function claimLocalInvite(profile) {
  try {
    const workspace=JSON.parse(localStorage.getItem(localWorkspace))
    const invite=workspace?.account_invites?.find(i=>i.email===profile.email)
    if (!invite) return
    Object.assign(profile,{role:invite.role,organization_id:invite.organization_id,full_name:invite.full_name})
    workspace.account_invites=workspace.account_invites.filter(i=>i.email!==profile.email)
    workspace.profiles.push(profile)
    localStorage.setItem(localWorkspace,JSON.stringify(workspace))
  } catch { /* Without a readable workspace there is no invitation to claim. */ }
}
function localAccount() {
  const id = sessionStorage.getItem(sessionKey)
  return id && (demoProfiles.find(p=>p.id===id) || readUsers().find(row=>row.profile.id===id)?.profile)
}

export function AccountProvider({children}) {
  const [account,setAccount] = useState(null)
  const [ready,setReady] = useState(false)
  const [error,setError] = useState('')
  const [attempt,setAttempt] = useState(0)
  useEffect(()=>{
    let active=true, subscription, version=0
    async function refresh(session) {
      const ticket=++version
      if (!active) return
      try {
        let profile
        if (session) {
          try { profile=await rpc('resolveai_account_profile');sessionStorage.setItem('resolveai.profile.'+session.user.id,JSON.stringify(profile)) }
          catch (failure) {
            const cached=sessionStorage.getItem('resolveai.profile.'+session.user.id)
            if (failure.code==='PGRST202' || (failure.status && failure.status<500) || !cached) throw failure
            profile=JSON.parse(cached)
          }
        } else profile=localAccount()
        if (!active || ticket!==version) return
        setAccount(profile ? {profile,local:!session} : null)
        setError('')
      } catch (failure) {
        if (active && ticket===version) { setAccount(null); setError(failure.code==='PGRST202' ? 'Apply migration 005 to open authenticated workspaces.' : failure.message) }
      } finally { if (active && ticket===version) setReady(true) }
    }
    async function init() {
      if (!isSupabaseConfigured) { await refresh(null); return }
      const client=await getClient()
      if (!active) return
      subscription=client.auth.onAuthStateChange((event,session)=>{
        if (event!=='TOKEN_REFRESHED') setTimeout(()=>{if(active) refresh(session)},0)
      }).data.subscription
    }
    init().catch(failure=>{if(active){setError(failure.message);setReady(true)}})
    return ()=>{active=false;subscription?.unsubscribe()}
  },[attempt])

  async function authenticate({email,password,fullName,register,local}) {
    email=email.trim().toLowerCase()
    if (!local) {
      const client=await getClient()
      const response=register ? await client.auth.signUp({email,password,options:{data:{full_name:fullName.trim()},emailRedirectTo:window.location.origin+'/login'}})
        : await client.auth.signInWithPassword({email,password})
      if (response.error) throw response.error
      if (!response.data.session) return null
      sessionStorage.removeItem(sessionKey)
      const profile=await rpc('resolveai_account_profile')
      setAccount({profile,local:false});setError('')
      return profile
    }
    async function openLocal() {
      const users=readUsers()
      let entry=users.find(row=>row.profile.email===email)
      if (register) {
        if(entry || demoProfiles.some(p=>p.email===email)) throw new Error('This email already has a browser-local account.')
        const salt=hex(crypto.getRandomValues(new Uint8Array(16)))
        const profile={id:crypto.randomUUID(),full_name:fullName.trim(),email,role:'citizen',organization_id:null,created_at:new Date().toISOString()}
        claimLocalInvite(profile)
        entry={profile,salt,verifier:await verifier(password,salt)}
        users.push(entry)
        localStorage.setItem(localUsers,JSON.stringify(users))
      } else if (!entry && demoProfiles.some(p=>p.email===email) && password===rehearsalPassword) {
        entry={profile:demoProfiles.find(p=>p.email===email)}
      } else if (!entry || await verifier(password,entry.salt)!==entry.verifier) throw new Error('Email or password is incorrect.')
      sessionStorage.setItem(sessionKey,entry.profile.id)
      setAccount({profile:entry.profile,local:true});setError('')
      return entry.profile
    }
    return navigator.locks ? navigator.locks.request(localUsers,openLocal) : openLocal()
  }
  async function signOut(){
    if(isSupabaseConfigured){const client=await getClient();const {error}=await client.auth.signOut({scope:'local'});if(error && error.name!=='AuthSessionMissingError') throw error}
    if (account && !account.local) {
      sessionStorage.removeItem('resolveai.cache.'+account.profile.id)
      sessionStorage.removeItem('resolveai.profile.'+account.profile.id)
    }
    sessionStorage.removeItem(sessionKey);setAccount(null);setError('')
  }
  return <AccountContext.Provider value={{account,ready,error,retry:()=>setAttempt(n=>n+1),authenticate,signOut}}>{children}</AccountContext.Provider>
}
export const useAccount = ()=>useContext(AccountContext)
