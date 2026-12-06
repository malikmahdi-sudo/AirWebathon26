import { useState } from 'react'
import { Clock3, FileText, MapPin, X } from 'lucide-react'
import { useApp } from '../context/AppContext'

export const dateLabel = value => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'UTC' }).format(new Date(value))
export function Timeline({ updates, profiles }) {
  return <ol className="timeline">{[...updates].sort((a,b) => b.created_at.localeCompare(a.created_at)).map(row => <li key={row.id}><strong>{row.remarks || row.new_status}</strong><small>{profiles.find(p => p.id === row.updated_by)?.full_name} · <time>{dateLabel(row.created_at)} {new Date(row.created_at).toISOString().slice(11,16)} UTC</time></small></li>)}</ol>
}
export function ComplaintInspector({ record, close }) {
  const { data, profile, busy, addNote } = useApp()
  const [note, setNote] = useState('')
  const [feedback, setFeedback] = useState('')
  const assigned = data.organizations.find(org => org.id === record.assigned_organization_id)
  async function save(e) {
    e.preventDefault()
    try { await addNote(record.id, note); setNote(''); setFeedback('Progress note saved.') }
    catch (failure) { setFeedback(failure.message) }
  }
  return <aside className="panel inspector" aria-label="Complaint details">
    <div className="panel-heading"><span className="reference">{record.reference_number}</span><button aria-label="Close complaint" onClick={close}><X size={16}/></button></div>
    <div className="details"><h2>{record.title}</h2><small className="location"><MapPin size={14}/>{record.location_text}</small><p>{record.description}</p>
      <dl><dt>Assigned team</dt><dd>{assigned?.name || 'Awaiting assignment'}</dd><dt>Current status</dt><dd>{record.status}</dd></dl>
      {data.complaint_evidence.filter(e => e.complaint_id === record.id).map(e => <a className="attachment" key={e.id} href={e.file_url} target="_blank" rel="noreferrer"><FileText size={16}/>{e.description}</a>)}
      <h3><Clock3 size={15}/>Status timeline</h3><Timeline updates={data.complaint_updates.filter(row => row.complaint_id === record.id)} profiles={data.profiles}/>
      {profile.role !== 'citizen' && <form onSubmit={save}><label htmlFor="note">Progress note</label><textarea id="note" value={note} maxLength={1000} required onChange={e => setNote(e.target.value)}/><button className="primary" disabled={busy || !note.trim()}>Save note</button><small role="status">{feedback}</small></form>}
    </div>
  </aside>
}
