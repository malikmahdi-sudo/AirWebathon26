import { useState } from 'react'
import { Clock3, MapPin, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { EvidencePreview } from './EvidencePreview'
import { ReviewPanel } from '../pages/admin/ReviewPanel'
import { FieldWork } from '../pages/organization/FieldWork'
import { approvedEvidence } from '../utils/citizenIntake'
import { publicAreas, publicSummary } from '../utils/publicIssues'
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
  const { data, profile, busy, addNote, publishIssue, answerRequest } = useApp()
  const [zone,setZone] = useState('')
  const [note, setNote] = useState('')
  const [feedback, setFeedback] = useState('')
  const assigned = data.organizations.find(org => org.id === record.assigned_organization_id)
  const files = data.complaint_evidence.filter(e => e.complaint_id === record.id &&
    (profile.role !== 'citizen' || e.evidence_type !== 'Resolution' || approvedEvidence(e, record, data.complaint_updates, data.profiles)))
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
    <div className="details"><h2>{record.title}</h2><small className="location"><MapPin size={14}/>{record.location_text}</small><p>{record.description}</p>
      <dl><dt>Assigned team</dt><dd>{assigned?.name || 'Awaiting assignment'}</dd><dt>Current status</dt><dd>{record.status}</dd></dl>
      {files.filter(file => !(profile.role === 'admin' && record.status === 'Resolution Submitted' && file.evidence_type === 'Resolution')).map(file => <EvidencePreview key={file.id} file={file} approved={file.evidence_type === 'Resolution' && approvedEvidence(file, record, data.complaint_updates, data.profiles)}/>)}
      {profile.role === 'admin' && <ReviewPanel key={record.id} record={record}/>}
      {profile.role==='admin' && record.status==='Resolved' && (record.is_public ?
        <Link className="attachment" to="/community-issues">View public issues board</Link> :
        <form className="admin-fields" onSubmit={async e=>{
          e.preventDefault()
          try { await publishIssue(record,zone); setFeedback('Public update published.') } catch (err) { setFeedback(err.message) }
        }}><h3>Public update</h3><p>{publicSummary(record.category)}</p><label>Generalized location<select required value={zone} onChange={e=>setZone(e.target.value)}>
          <option value="">Choose a public area</option>{publicAreas.map(area=><option key={area}>{area}</option>)}</select></label>
          <button className="primary" disabled={busy || !zone}>Publish anonymized update</button></form>)}
      {profile.role === 'organization' && <FieldWork record={record}/>}
      <h3><Clock3 size={15}/>Status timeline</h3><Timeline detailed updates={data.complaint_updates.filter(row => row.complaint_id === record.id)} profiles={data.profiles}/>
      {(profile.role === 'admin' || (profile.role === 'citizen' && record.status==='Needs More Information')) && <form onSubmit={save}><label htmlFor="note">{profile.role==='citizen'?'Requested information':'Progress note'}</label><textarea id="note" value={note} maxLength={1000} required onChange={e => setNote(e.target.value)}/><button className="primary" disabled={busy || !note.trim()}>{profile.role==='citizen'?'Send reply':'Save note'}</button></form>}
      {feedback && <small role="status">{feedback}</small>}
    </div>
  </aside>
}
