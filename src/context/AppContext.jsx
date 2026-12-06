import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createDemoData, defaultProfileId, demoProfiles, scopeData } from '../data/seedData'
import { useAccount } from './AccountContext'
import { rpc, fallbackReason, isSupabaseConfigured } from '../lib/supabase'
import { duplicateTerms, smartDuplicate, smartTriage } from '../utils/aiTriage'
import { appendSubmission } from '../utils/citizenIntake'
import { applyReview, applyDepartment, applyAccount } from '../utils/adminWorkflow'
import { applyEdit, applyWithdraw } from '../utils/citizenChanges'
import { applyFieldUpdate } from '../utils/fieldWorkflow'
import { uploadEvidence } from '../lib/storage'
import { applyPublication, boardKey, projectLocalBoard } from '../utils/publicIssues'

const AppContext = createContext(null)
const demoKey = 'resolveai.demo.v2'
const identityKey = 'resolveai.demo.identity'
const emptyData = { organizations: [], profiles: [], complaints: [], complaint_updates: [], complaint_evidence: [] }

function readIdentity() {
  try { return localStorage.getItem(identityKey) } catch { return null }
}
function readLocal(datasetKey,account) {
  try {
    const saved = JSON.parse(localStorage.getItem(datasetKey))
    if (saved && Object.keys(emptyData).every(key => Array.isArray(saved[key]))) {
      if (account && !saved.profiles.some(p=>p.id===account.profile.id)) saved.profiles.push(account.profile)
      return saved
    }
  } catch { /* A missing or unreadable snapshot starts a clean demo. */ }
  if (account) return { ...structuredClone(emptyData), organizations:createDemoData().organizations, profiles:demoProfiles.some(p=>p.id===account.profile.id)?[...demoProfiles]:[...demoProfiles,account.profile] }
  return createDemoData()
}

export function AppProvider({ children, entryRole }) {
  const { account } = useAccount()
  const datasetKey = account ? 'resolveai.local.workspace.v1' : demoKey
  const [identity, setIdentity] = useState(() => readIdentity() || defaultProfileId)
  const saved = demoProfiles.find(row => row.id === identity) || demoProfiles[0]
  const profile = account?.profile || (entryRole && saved.role !== entryRole ? demoProfiles.find(p => p.role === entryRole) : saved)
  useEffect(() => {
    if (!account && profile.id !== identity) {
      setIdentity(profile.id)
      try { localStorage.setItem(identityKey, profile.id) } catch { /* In-memory session is available. */ }
    }
  }, [profile.id, identity, account])
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [revision, setRevision] = useState(0)
  const reload = () => setRevision(value => value + 1)
  const current = snapshot?.actor === profile.id ? snapshot : null
  const data = current?.data || emptyData
  const mode = current?.mode || 'loading'

  // Live reads and writes exist only for signed-in Supabase accounts. The server takes the
  // actor from the session token; the sample workspace never leaves this browser.
  const live = isSupabaseConfigured && account && !account.local
  const workspaceRpc = (name,args,signal) => name==='load' ? rpc('resolveai_account_load',{},signal) : rpc('resolveai_account_action',{operation:name,payload:args},signal)

  useEffect(() => {
    const controller = new AbortController()
    const publish = (mode, data, reason = '') => {
      if (!controller.signal.aborted) setSnapshot({ actor: profile.id, mode, data, reason })
    }
    async function load() {
      setError('')
      let reason = import.meta.env.MODE === 'rehearsal' ? 'Local rehearsal workspace' : isSupabaseConfigured ? 'Sample workspace stored in this browser' : 'Supabase keys unavailable'
      if (live) {
        try {
          const records = await workspaceRpc('load', { actor_id: profile.id }, controller.signal)
          if (account) { try { sessionStorage.setItem('resolveai.cache.'+profile.id,JSON.stringify(records)) } catch { /* Large evidence can exceed the browser cache. */ } }
          publish('live', records)
          return
        } catch (failure) {
          if (controller.signal.aborted) return
          reason = fallbackReason(failure)
          if (account && reason==='Connection unavailable') {
            const cached=sessionStorage.getItem('resolveai.cache.'+profile.id)
            if(cached) { publish('cached',JSON.parse(cached),reason);return }
          }
          publish('error', emptyData)
          setError(failure.message)
          return
        }
      }
      publish('local', scopeData(readLocal(datasetKey,account), profile), reason)
    }
    load()
    window.addEventListener('online', reload)
    function refreshLocal(event) { if (event.key === datasetKey) reload() }
    window.addEventListener('storage', refreshLocal)
    return () => {
      controller.abort()
      window.removeEventListener('online', reload)
      window.removeEventListener('storage', refreshLocal)
    }
  }, [profile, revision, account, datasetKey])

  function switchProfile(id) {
    if (account || writing.current || !demoProfiles.some(row => row.id === id)) return
    setIdentity(id)
    setError('')
    try { localStorage.setItem(identityKey, id) } catch { /* Session selection still works. */ }
  }

  // `prepare` runs only for live saves, after the workspace is locked (e.g. Storage uploads).
  async function mutate(name, args, updateLocal, prepare) {
    if (mode==='cached') throw new Error('Reconnect to save changes to this account.')
    if (writing.current || !['live', 'local'].includes(mode)) throw new Error('Workspace is busy')
    writing.current = true
    setBusy(true)
    setError('')
    let committed = false
    try {
      if (mode === 'live') {
        await workspaceRpc(name, prepare ? await prepare(args) : args)
        committed = true
        const next = await workspaceRpc('load', { actor_id: profile.id })
        if(account) { try{sessionStorage.setItem('resolveai.cache.'+profile.id,JSON.stringify(next))}catch{ /* The live save is complete. */ } }
        setSnapshot({ ...current, data: next })
      } else {
        const save = () => {
          const next = updateLocal(readLocal(datasetKey,account))
          localStorage.setItem(datasetKey, JSON.stringify(next))
          localStorage.setItem(account ? boardKey+'.accounts' : boardKey, JSON.stringify(projectLocalBoard(next.complaints)))
          setSnapshot({ ...current, data: scopeData(next, profile) })
        }
        if (navigator.locks) await navigator.locks.request(datasetKey, save)
        else save()
      }
    } catch (failure) {
      if (mode === 'live' && (failure.code === 'PGRST202' || /Unknown (workspace|account|department) action/.test(failure.message)))
        throw new Error('Apply migration 006 in Supabase to enable this action.')
      if (mode === 'live' && fallbackReason(failure)) {
        reload()
        throw new Error(committed ? 'Saved in Supabase. Refresh when connected to see the result.' : 'Connection interrupted. Reconnect and check the timeline before retrying.')
      }
      setError(failure.message)
      throw failure
    } finally {
      writing.current = false
      setBusy(false)
    }
  }

  function addNote(id, input) {
    const note = input.trim()
    const item = data.complaints.find(row => row.id === id)
    if (!item || profile.role === 'citizen' || !note || note.length > 1000) throw new Error('Select an assigned record and enter a valid note.')
    return mutate('add_note', { actor_id: profile.id, record_id: id, note }, next => {
      const record = scopeData(next, profile).complaints.find(row => row.id === id)
      if (!record) throw new Error('This record is no longer available.')
      record.updated_at = new Date().toISOString()
      next.complaint_updates.push({ id: crypto.randomUUID(), complaint_id: id, updated_by: profile.id,
        previous_status: record.status, new_status: record.status, remarks: note, created_at: record.updated_at })
      return next
    })
  }
  const resetDemoData = () => { if(account) throw new Error('Reset is available in the sample workspace only.');return mutate('reset', {}, createDemoData) }
  function publishIssue(record, zone, summary) {
    return mutate('publish', { record_id:record.id, zone, summary }, next => applyPublication(next, profile, record.id, { zone, summary }))
  }
  function unpublishIssue(record) {
    return mutate('unpublish', { record_id:record.id }, next => applyPublication(next, profile, record.id, null))
  }
  async function editReport(record, fields) {
    const draft = { title:fields.title.trim(), description:fields.description.trim(), location:fields.location.trim(),
      latitude:record.latitude ?? null, longitude:record.longitude ?? null }
    if (!draft.title || !draft.description || !draft.location) throw new Error('Enter a title, description and location.')
    const { source, ...analysis } = await smartTriage(draft, data.organizations, { timeoutMs:6000 })
    draft.analysis = analysis
    return mutate('edit_report', { record_id:record.id, expected_updated_at:record.updated_at, draft },
      next => applyEdit(next, profile, record, draft))
  }
  function withdrawReport(record, reason) {
    return mutate('withdraw', { record_id:record.id, expected_updated_at:record.updated_at, reason:reason.trim() },
      next => applyWithdraw(next, profile, record, reason))
  }
  function manageAccount(accountChange) {
    return mutate('admin_account', { account:accountChange }, next => applyAccount(next, profile, accountChange))
  }
  function answerRequest(record, text) {
    const reply = text.trim()
    return mutate('reply', {actor_id:profile.id,record_id:record.id,expected_updated_at:record.updated_at,reply}, next=>{
      const item = next.complaints.find(c=>c.id===record.id)
      if (profile.role!=='citizen' || item?.citizen_id!==profile.id || item.status!=='Needs More Information' ||
        item.updated_at!==record.updated_at || !reply || reply.length>1000) throw new Error('Check the request and enter a reply.')
      const stamp = new Date(Math.max(Date.now(),Date.parse(item.updated_at)+1)).toISOString()
      next.complaint_updates.push({id:crypto.randomUUID(),complaint_id:item.id,updated_by:profile.id,previous_status:item.status,
        new_status:'Under Review',remarks:reply,created_at:stamp})
      Object.assign(item,{status:'Under Review',updated_at:stamp})
      return next
    })
  }
  const evidenceTarget = recordId => ({ scope: account ? 'account' : 'demo', ownerId: profile.id, recordId })
  function fieldUpdate(record, action, remarks, photo) {
    const args = { actor_id:profile.id, record_id:record.id, expected_updated_at:record.updated_at, action, remarks, photo }
    return mutate('field_update', args, next => applyFieldUpdate(next, profile, args),
      async live => live.photo ? { ...live, photo: await uploadEvidence(live.photo, evidenceTarget(record.id)) } : live)
  }
  function reviewComplaint(record, decision) {
    if (decision.action==='reopen') return mutate('reopen',{actor_id:profile.id,record_id:record.id,expected_updated_at:record.updated_at,note:decision.remarks},next=>applyReview(next,profile,record,decision))
    return mutate('admin_review', { actor_id: profile.id, record_id: record.id, expected_updated_at: record.updated_at, decision },
      next => applyReview(next, profile, record, decision))
  }
  function manageDepartment(department) {
    return mutate('admin_department', { actor_id: profile.id, department },
      next => applyDepartment(next, profile, department))
  }
  async function submitComplaint(id, fields) {
    if (profile.role !== 'citizen') throw new Error('Select a requester account to submit a complaint.')
    const draft = { title: fields.title.trim(), description: fields.description.trim(),
      location: fields.location.trim(), latitude:fields.latitude === '' || fields.latitude == null ? null : Number(fields.latitude), longitude:fields.longitude === '' || fields.longitude == null ? null : Number(fields.longitude), photo: fields.photo || null }
    if (!draft.title || !draft.description || !draft.location) throw new Error('Enter a title, description and location.')
    if ((draft.latitude===null)!==(draft.longitude===null) || (draft.latitude!==null && (!Number.isFinite(draft.latitude) || !Number.isFinite(draft.longitude) || Math.abs(draft.latitude)>90 || Math.abs(draft.longitude)>180))) throw new Error('Enter both latitude and longitude within the indicated ranges.')
    // Use the recommendation the requester saw (Gemini or local). When none was ready yet,
    // ask Gemini once more and fall back to the local engine.
    const { source, ...analysis } = fields.analysis || await smartTriage(draft, data.organizations, { timeoutMs:6000 })
    draft.analysis = analysis
    await mutate(draft.latitude===null ? 'submit':'submit_with_location', { actor_id: profile.id, request_id: id, draft },
      next => appendSubmission(next, profile.id, id, draft),
      async live => live.draft.photo ? { ...live, draft: { ...live.draft, photo: await uploadEvidence(live.draft.photo, evidenceTarget(id)) } } : live)
    return id
  }
  // Returns { reference, reason, source } or null. Gemini compares meaning against the open records
  // this account can read; in live mode the server-side keyword RPC also covers other requesters' reports.
  async function checkDuplicate(fields,signal) {
    const {terms,places}=duplicateTerms(fields)
    if (!terms.length || !places.length) return null
    const records=mode==='local' ? readLocal(datasetKey,account).complaints : data.complaints
    const result=await smartDuplicate(fields,records,{signal})
    if (result.reference) return result
    if (mode==='live') {
      const reference=await workspaceRpc('duplicates',{actor_id:profile.id,terms,places},signal)
      return reference ? { reference, reason:'An open report at a similar location shares issue keywords.', source:'local' } : null
    }
    return null
  }
  return <AppContext.Provider value={{ data, profile, checkDuplicate, profiles: account ? [profile] : demoProfiles, mode, reason: current?.reason,
    busy, error, switchProfile, addNote, fieldUpdate, submitComplaint, reviewComplaint, manageDepartment, manageAccount, publishIssue, unpublishIssue,
    editReport, withdrawReport, answerRequest, resetDemoData, reload }}>{children}</AppContext.Provider>
}

export const useApp = () => useContext(AppContext)
