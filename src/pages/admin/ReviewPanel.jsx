import { useState } from 'react'
import { ClipboardCheck, ScanText } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { categories, priorities } from '../../utils/adminWorkflow'
import { EvidencePreview } from '../../components/EvidencePreview'
import { AiReviewAssist } from './AiReviewAssist'

export function ReviewPanel({ record }) {
  const { data, busy, reviewComplaint } = useApp()
  const suggestion = data.organizations.find(o => o.id === record.ai_suggested_organization_id)
  const [category, setCategory] = useState(record.category)
  const [priority, setPriority] = useState(record.priority)
  const [summary, setSummary] = useState(record.confirmed_summary || record.ai_summary || record.title)
  const [team, setTeam] = useState(suggestion?.is_active && suggestion.id !== record.assigned_organization_id ? suggestion.id : '')
  const [remarks, setRemarks] = useState('')
  const [feedback, setFeedback] = useState('')
  const verify = record.status === 'Resolution Submitted'
  const assigned = record.status === 'Assigned'
  const intake = ['Submitted','Under Review','Assigned'].includes(record.status)
  const activeTeams = data.organizations.filter(o => o.is_active && o.id !== record.assigned_organization_id)
  async function decide(action) {
    try {
      await reviewComplaint(record, { action, category, priority, summary, organization_id:team, remarks })
      setRemarks(''); setFeedback('Decision recorded.')
    } catch (err) { setFeedback(err.message) }
  }
  const history = data.complaint_updates.filter(u => u.complaint_id === record.id)
  const lastSubmission = history.filter(u => u.new_status === 'Resolution Submitted' && u.previous_status === 'In Progress').sort((a,b) => Date.parse(b.created_at)-Date.parse(a.created_at))[0]
  const lastReturn = Math.max(0,...history.filter(u => u.previous_status === 'Resolution Submitted' && u.new_status === 'In Progress').map(u => Date.parse(u.created_at)))
  const currentEvidence = data.complaint_evidence.filter(e => e.complaint_id === record.id && e.evidence_type === 'Resolution' && Date.parse(e.created_at) > lastReturn)
  return <div className="admin-review">
    {verify && <section><h3><ClipboardCheck size={16}/>Submitted resolution</h3><p>{lastSubmission?.remarks || 'No submission note recorded.'}</p>
      {currentEvidence.map(file => <EvidencePreview key={file.id} file={file}/>)}{!currentEvidence.length && <small>No evidence attached to this submission.</small>}</section>}
    {intake && <AiReviewAssist record={record} onApply={s=>{setCategory(s.category);setPriority(s.priority);setSummary(s.summary);if(s.organization_id) setTeam(s.organization_id);setFeedback('AI suggestion copied into the form. Review it, then confirm or assign.')}}/>}
    <details><summary><ScanText size={15}/>AI analysis saved at submission</summary><dl>
      <dt>Suggested category and priority</dt><dd>{record.ai_category || record.category} · {record.ai_priority || record.priority}</dd>
      <dt>AI summary</dt><dd>{record.ai_summary || 'Manual review requested'}</dd><dt>Recommended department</dt><dd>{suggestion?.name || 'Manual routing'}</dd></dl></details>
    {!(intake || verify) && record.confirmed_summary && <p>Reviewed summary: {record.confirmed_summary}</p>}
    {(intake || verify) && <fieldset disabled={busy} className="admin-fields"><legend>{verify ? 'Verification decision' : 'Triage decision'}</legend>
      {intake && <><label>Confirmed category<select value={category} onChange={e=>setCategory(e.target.value)}>{categories.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Confirmed priority<select value={priority} onChange={e=>setPriority(e.target.value)}>{priorities.map(v=><option key={v}>{v}</option>)}</select></label>
      <label>Reviewed summary<textarea value={summary} maxLength={240} rows={3} onChange={e=>setSummary(e.target.value)}/></label>
      <label>{assigned ? 'New department':'Responsible department'}<select value={team} onChange={e=>setTeam(e.target.value)}><option value="">Choose an active department</option>{activeTeams.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label></>}
      <label>Decision remarks<textarea rows={2} maxLength={1000} value={remarks} onChange={e=>setRemarks(e.target.value)} placeholder={verify ? 'Explain your verification decision' : 'Required for rejection, reopening or information requests'}/></label>
      <div className="review-actions">{verify ? <><button className="primary" disabled={!remarks.trim()} onClick={()=>decide('approve')}>Approve resolution</button>
        <button disabled={!remarks.trim()} onClick={()=>decide('return')}>Reject evidence</button></> :
      <><button className="primary" disabled={!activeTeams.some(o=>o.id===team) || !summary.trim()} onClick={()=>decide('assign')}>{assigned?'Reassign department':'Assign department'}</button>
      {assigned && <button disabled={!remarks.trim()} onClick={()=>decide('reopen')}>Reopen for reassignment</button>}
      {!assigned && <><button disabled={!summary.trim()} onClick={()=>decide('triage')}>Confirm triage</button>
        <button disabled={!remarks.trim()} onClick={()=>decide('request_info')}>Request more information</button>
        <button disabled={!remarks.trim()} onClick={()=>decide('reject')}>Reject complaint</button></>}</>}</div>
    </fieldset>}
    {feedback && <p role="status">{feedback}</p>}
  </div>
}
