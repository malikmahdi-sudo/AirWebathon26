import { useState } from 'react'
import { Clock3, MapPin, ScanText, X } from 'lucide-react'
import { useAccount } from '../context/AccountContext'
import { useApp } from '../context/AppContext'
import { EvidencePreview } from './EvidencePreview'
import { ReviewPanel } from '../pages/admin/ReviewPanel'
import { FieldWork } from '../pages/organization/FieldWork'
import { approvedEvidence } from '../utils/citizenIntake'
import { publicAreas, publishableStatuses, suggestPublicSummary } from '../utils/publicIssues'
import { editableStatuses, withdrawableStatuses } from '../utils/citizenChanges'
import { LocationMap } from './LocationMap'
import { Link } from 'react-router-dom'

export const dateLabel = value => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(value))
export function Timeline({ updates, profiles, detailed = false }) {
  return <ol className="timeline">{[...updates].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at)).map(row => {
    const actor = profiles.find(p => p.id === row.updated_by)
    return <li key={row.id}>{detailed && <small className="audit-status">{row.previous_status && row.previous_status !== row.new_status ? row.previous_status + ' → ' : ''}{row.new_status}</small>}
      <strong>{row.remarks || row.new_status}</strong><small>{actor?.role === 'admin' ? 'Operations Admin · ' : ''}{actor?.full_name} · <time dateTime={row.created_at}>{dateLabel(row.created_at)} {new Date(row.created_at).toISOString().slice(11,16)} UTC</time></small></li>
  })}</ol>
}
export function ComplaintInspector({ record, close }) {
  const { data, profile, busy, addNote, answerRequest } = useApp()
  const [note, setNote] = useState('')
  const [feedback, setFeedback] = useState('')
  const assigned = data.organizations.find(org => org.id === record.assigned_organization_id)
  const files = data.complaint_evidence.filter(e => e.complaint_id === record.id &&
    (profile.role !== 'citizen' || e.evidence_type !== 'Resolution' || approvedEvidence(e, record, data.complaint_updates, data.profiles)))
  const requested = profile.role==='citizen' && record.status==='Needs More Information'
  const question = requested && data.complaint_updates.filter(u=>u.complaint_id===record.id && u.new_status==='Needs More Information' && u.previous_status!==u.new_status).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]
  const hasCoordinates = Number.isFinite(record.latitude) && Number.isFinite(record.longitude)
  async function save(e) {
    e.preventDefault()
    try {
      if (profile.role==='citizen') { await answerRequest(record,note); setFeedback('Reply sent to Operations.') }
      else { await addNote(record.id,note); setFeedback('Progress note saved.') }
      setNote('')
    }
    catch (failure) { setFeedback(failure.message) }
  }
  return <aside className="panel inspector" aria-label="Complaint details">
    <div className="panel-heading"><span className="reference">{record.reference_number}</span><button autoFocus aria-label="Close complaint" onClick={close}><span className="back-label">Back to queue</span><X size={16}/></button></div>
    <div className="details"><h2>{record.title}</h2><p>{record.description}</p>
      {requested && <form className="action-banner" onSubmit={save}><h3>Operations needs more information</h3><p>{question?.remarks || 'Add the details needed to continue the review.'}</p>
        <label htmlFor="reply">Requested information</label><textarea id="reply" maxLength={1000} value={note} required onChange={e=>setNote(e.target.value)}/><button className="primary" disabled={busy || !note.trim()}>Send reply</button></form>}
      {profile.role === 'organization' && (record.confirmed_summary || record.ai_summary) && <section className="location-card"><h3><ScanText size={16}/>Operations summary</h3>
        <p>{record.confirmed_summary || record.ai_summary}</p><small>{record.category}{record.subcategory ? ' · ' + record.subcategory : ''} · {record.priority} priority · {record.confirmed_summary ? 'Reviewed by Operations' : 'AI summary'}</small></section>}
      <section className="location-card"><h3><MapPin size={16}/>Reported location</h3><p>{record.location_text}</p>
        {hasCoordinates && <LocationMap latitude={record.latitude} longitude={record.longitude}/>}</section>
      <dl><dt>Assigned team</dt><dd>{assigned?.name || 'Awaiting assignment'}</dd><dt>Current status</dt><dd>{record.status}</dd></dl>
      {files.filter(file => !(profile.role === 'admin' && record.status === 'Resolution Submitted' && file.evidence_type === 'Resolution')).map(file => <EvidencePreview key={file.id} file={file} approved={file.evidence_type === 'Resolution' && approvedEvidence(file, record, data.complaint_updates, data.profiles)}/>)}
      {profile.role === 'admin' && <ReviewPanel key={record.id} record={record}/>}
      {profile.role==='admin' && (publishableStatuses.includes(record.status) || record.is_public) && <PublicEntry record={record}/>}
      {profile.role==='citizen' && record.citizen_id===profile.id && <RequesterChanges record={record}/>}
      {profile.role === 'organization' && <FieldWork record={record}/>}
      <h3><Clock3 size={15}/>Status timeline</h3><Timeline detailed updates={data.complaint_updates.filter(row => row.complaint_id === record.id)} profiles={data.profiles}/>
      {profile.role === 'admin' && <form onSubmit={save}><label htmlFor="note">Progress note</label><textarea id="note" value={note} maxLength={1000} required onChange={e => setNote(e.target.value)}/><button className="primary" disabled={busy || !note.trim()}>Save note</button></form>}
      {feedback && <small role="status">{feedback}</small>}
    </div>
  </aside>
}

function PublicEntry({ record }) {
  const { busy, publishIssue, unpublishIssue } = useApp()
  const { account } = useAccount()
  const [open, setOpen] = useState(false)
  const [zone, setZone] = useState(record.public_location || '')
  const [summary, setSummary] = useState(record.public_summary || suggestPublicSummary(record, record.public_location))
  const [feedback, setFeedback] = useState('')
  const editable = publishableStatuses.includes(record.status)
  async function publish(e) {
    e.preventDefault()
    try { await publishIssue(record, zone, summary); setFeedback('Public board entry saved.'); setOpen(false) } catch (err) { setFeedback(err.message) }
  }
  async function unpublish() {
    try { await unpublishIssue(record); setFeedback('Removed from the public board.') } catch (err) { setFeedback(err.message) }
  }
  return <section className="admin-fields public-entry"><h3>Community board</h3>
    {record.is_public ? <><p>“{record.public_summary}”</p><small>{record.public_location} · shows the live status{record.status==='Rejected' ? ' (hidden while rejected)' : ''}</small>
      <div className="review-actions"><Link className="text-link" to={account?.local ? '/community-issues?workspace=local' : account ? '/community-issues' : '/community-issues?workspace=sample'}>View board</Link>
        {editable && !open && <button type="button" disabled={busy} onClick={() => setOpen(true)}>Edit entry</button>}
        <button type="button" disabled={busy} onClick={unpublish}>Unpublish</button></div></> :
      !open && <><p>Not on the public board. Publish a reviewed summary so the community can follow this {record.status === 'Resolved' ? 'repair' : 'issue'}.</p>
        <div className="review-actions"><button type="button" disabled={busy} onClick={() => setOpen(true)}>Prepare public entry</button></div></>}
    {open && <form onSubmit={publish}>
      <label>Generalized location<select required value={zone} onChange={e => { setZone(e.target.value); if (!record.is_public) setSummary(suggestPublicSummary(record, e.target.value)) }}>
        <option value="">Choose a public area</option>{publicAreas.map(area => <option key={area}>{area}</option>)}</select></label>
      <label>Anonymized summary<textarea rows={2} maxLength={200} value={summary} onChange={e => setSummary(e.target.value)}/>
        <small>No names, contact details, room numbers or exact addresses. Category, priority, date and live status are shown beside it.</small></label>
      <div className="review-actions"><button className="primary" disabled={busy || !zone || !summary.trim()}>{record.is_public ? 'Save entry' : 'Publish to board'}</button>
        <button type="button" onClick={() => setOpen(false)}>Cancel</button></div></form>}
    {feedback && <small role="status">{feedback}</small>}
  </section>
}

function RequesterChanges({ record }) {
  const { busy, editReport, withdrawReport } = useApp()
  const [mode, setMode] = useState('')
  const [fields, setFields] = useState({ title:record.title, description:record.description, location:record.location_text })
  const [reason, setReason] = useState('')
  const [feedback, setFeedback] = useState('')
  const canEdit = editableStatuses.includes(record.status)
  const canWithdraw = withdrawableStatuses.includes(record.status)
  if (!canEdit && !canWithdraw) return null
  const set = key => e => setFields(f => ({ ...f, [key]:e.target.value }))
  async function save(e) {
    e.preventDefault()
    try { await editReport(record, fields); setMode(''); setFeedback('Report updated. Triage was refreshed.') } catch (err) { setFeedback(err.message) }
  }
  async function withdraw(e) {
    e.preventDefault()
    try { await withdrawReport(record, reason); setFeedback('Report withdrawn.') } catch (err) { setFeedback(err.message) }
  }
  return <section className="requester-changes">
    {!mode && <div className="review-actions">{canEdit && <button type="button" disabled={busy} onClick={() => setMode('edit')}>Edit report</button>}
      <button type="button" disabled={busy} onClick={() => setMode('withdraw')}>Withdraw report</button>
      <small>{canEdit ? 'You can edit until Operations opens the review.' : 'You can withdraw until a department is assigned.'}</small></div>}
    {mode === 'edit' && <form className="admin-fields" onSubmit={save}><h3>Edit report</h3>
      <label>Title<input required maxLength={140} value={fields.title} onChange={set('title')}/></label>
      <label>Description<textarea required rows={4} maxLength={4000} value={fields.description} onChange={set('description')}/></label>
      <label>Location<input required maxLength={200} value={fields.location} onChange={set('location')}/></label>
      <div className="review-actions"><button className="primary" disabled={busy}>Save changes</button><button type="button" onClick={() => setMode('')}>Cancel</button></div></form>}
    {mode === 'withdraw' && <form className="admin-fields" onSubmit={withdraw}><h3>Withdraw this report?</h3>
      <p>Operations will stop working on it. The record and its timeline stay in your list.</p>
      <label>Reason (optional)<textarea rows={2} maxLength={500} value={reason} onChange={e => setReason(e.target.value)}/></label>
      <div className="review-actions"><button className="primary" disabled={busy}>Withdraw report</button><button type="button" onClick={() => setMode('')}>Keep report</button></div></form>}
    {feedback && <small role="status">{feedback}</small>}
  </section>
}
