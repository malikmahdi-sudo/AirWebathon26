import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { createDemoData, defaultProfileId, demoProfiles, scopeData } from '../data/seedData'
import { demoRpc, fallbackReason, isSupabaseConfigured } from '../lib/supabase'
import { aiTriage } from '../utils/aiTriage'
import { appendSubmission } from '../utils/citizenIntake'
import { applyReview, applyDepartment } from '../utils/adminWorkflow'
import { applyFieldUpdate } from '../utils/fieldWorkflow'
import { boardKey, projectLocalBoard, publicAreas } from '../utils/publicIssues'

const AppContext = createContext(null)
const datasetKey = 'resolveai.demo.v1'
const identityKey = 'resolveai.demo.identity'
const emptyData = { organizations: [], profiles: [], complaints: [], complaint_updates: [], complaint_evidence: [] }

function readIdentity() {
  try { return localStorage.getItem(identityKey) } catch { return null }
}
function readLocal() {
  try {
    const saved = JSON.parse(localStorage.getItem(datasetKey))
    if (saved && Object.keys(emptyData).every(key => Array.isArray(saved[key]))) return saved
  } catch { /* A missing or unreadable snapshot starts a clean demo. */ }
  return createDemoData()
}

export function AppProvider({ children, entryRole }) {
  const [identity, setIdentity] = useState(() => readIdentity() || defaultProfileId)
  const saved = demoProfiles.find(row => row.id === identity) || demoProfiles[0]
  const profile = entryRole && saved.role !== entryRole ? demoProfiles.find(p => p.role === entryRole) : saved
  useEffect(() => {
    if (profile.id !== identity) {
      setIdentity(profile.id)
      try { localStorage.setItem(identityKey, profile.id) } catch { /* In-memory session is available. */ }
    }
  }, [profile.id, identity])
  const [snapshot, setSnapshot] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const [revision, setRevision] = useState(0)
  const reload = () => setRevision(value => value + 1)
  const current = snapshot?.actor === profile.id ? snapshot : null
  const data = current?.data || emptyData
  const mode = current?.mode || 'loading'

  useEffect(() => {
    const controller = new AbortController()
    const publish = (mode, data, reason = '') => {
      if (!controller.signal.aborted) setSnapshot({ actor: profile.id, mode, data, reason })
    }
    async function load() {
      setError('')
      let reason = import.meta.env.MODE === 'rehearsal' ? 'Local rehearsal workspace' : 'Supabase keys unavailable'
      if (isSupabaseConfigured) {
        try {
          const records = await demoRpc('load', { actor_id: profile.id }, controller.signal)
          publish('live', records)
          return
        } catch (failure) {
          if (controller.signal.aborted) return
          reason = fallbackReason(failure)
          if (!reason) {
            publish('error', emptyData)
            setError(failure.message)
            return
          }
        }
      }
      publish('local', scopeData(readLocal(), profile), reason)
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
  }, [profile, revision])

  function switchProfile(id) {
    if (writing.current || !demoProfiles.some(row => row.id === id)) return
    setIdentity(id)
    setError('')
    try { localStorage.setItem(identityKey, id) } catch { /* Session selection still works. */ }
  }

  async function mutate(name, args, updateLocal) {
    if (writing.current || !['live', 'local'].includes(mode)) throw new Error('Workspace is busy')
    writing.current = true
    setBusy(true)
    setError('')
    let committed = false
    try {
      if (mode === 'live') {
        await demoRpc(name, args)
        committed = true
        const next = await demoRpc('load', { actor_id: profile.id })
        setSnapshot({ ...current, data: next })
      } else {
        const save = () => {
          const next = updateLocal(readLocal())
          localStorage.setItem(datasetKey, JSON.stringify(next))
          localStorage.setItem(boardKey, JSON.stringify(projectLocalBoard(next.complaints)))
          setSnapshot({ ...current, data: scopeData(next, profile) })
        }
        if (navigator.locks) await navigator.locks.request(datasetKey, save)
        else save()
      }
    } catch (failure) {
      if (['publish','reply'].includes(name) && failure.code === 'PGRST202') throw new Error('Apply the demo completion migration in Supabase to enable this action.')
      if (name === 'field_update' && failure.code === 'PGRST202') throw new Error('Apply the field workflow migration in Supabase to enable field updates.')
      if (name.startsWith('admin_') && failure.code === 'PGRST202') {
        throw new Error('Apply the Operations Admin migration in Supabase to enable this action.')
      }
      if (name === 'submit' && failure.code === 'PGRST202') {
        throw new Error('Citizen intake is pending setup in Supabase. Your draft is still here.')
      }
      const reason = mode === 'live' && fallbackReason(failure)
      if (reason) setSnapshot({ actor: profile.id, mode: 'local', data: scopeData(readLocal(), profile), reason })
      const message = reason ? (committed ? 'Saved in Supabase. Refresh when connected to see the result.' :
        'Connection interrupted. Check the live timeline before retrying. Local demo is available.') : failure.message
      setError(message)
      throw new Error(message)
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
  const resetDemoData = () => mutate('reset', {}, createDemoData)
  function publishIssue(record, zone) {
    return mutate('publish', { actor_id:profile.id, record_id:record.id, zone }, next => {
      const item = next.complaints.find(c=>c.id===record.id)
      if (profile.role!=='admin' || item?.status!=='Resolved' || !publicAreas.includes(zone)) throw new Error('Select a general area for a verified repair.')
      if (!item.is_public) {
        Object.assign(item,{is_public:true,public_location:zone})
        next.complaint_updates.push({id:crypto.randomUUID(),complaint_id:item.id,updated_by:profile.id,previous_status:item.status,new_status:item.status,
          remarks:'Anonymized update published to the community board.',created_at:new Date().toISOString()})
      }
      return next
    })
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
  function fieldUpdate(record, action, remarks, photo) {
    const args = { actor_id:profile.id, record_id:record.id, expected_updated_at:record.updated_at, action, remarks, photo }
    return mutate('field_update', args, next => applyFieldUpdate(next, profile, args))
  }
  function reviewComplaint(record, decision) {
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
      location: fields.location.trim(), photo: fields.photo || null }
    if (!draft.title || !draft.description || !draft.location) throw new Error('Enter a title, description and location.')
    draft.analysis = aiTriage(draft, data.organizations)
    await mutate('submit', { actor_id: profile.id, request_id: id, draft },
      next => appendSubmission(next, profile.id, id, draft))
    return id
  }
  return <AppContext.Provider value={{ data, profile, profiles: demoProfiles, mode, reason: current?.reason,
    busy, error, switchProfile, addNote, fieldUpdate, submitComplaint, reviewComplaint, manageDepartment, publishIssue, answerRequest, resetDemoData, reload }}>{children}</AppContext.Provider>
}

export const useApp = () => useContext(AppContext)
