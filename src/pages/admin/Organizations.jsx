import { useState } from 'react'
import { Network, Plus, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { categories, isActiveComplaint } from '../../utils/adminWorkflow'

export function Organizations() {
  const { data, manageDepartment, busy } = useApp()
  const [adding, setAdding] = useState(false)
  const [feedback, setFeedback] = useState('')
  async function add(e) {
    e.preventDefault()
    const fields = Object.fromEntries(new FormData(e.currentTarget))
    try {
      await manageDepartment({ action:'add', id:crypto.randomUUID(), ...fields })
      setAdding(false); setFeedback(fields.name.trim() + ' added.')
    } catch (err) { setFeedback(err.message) }
  }
  async function toggle(org) {
    try {
      await manageDepartment({ action:'set_active', id:org.id, active:!org.is_active })
      setFeedback(org.name + (org.is_active ? ' deactivated.' : ' activated.'))
    } catch (err) { setFeedback(err.message) }
  }
  return <section className="panel"><div className="panel-heading"><h2><Network size={18}/>Registered departments</h2>
    <button disabled={busy} onClick={() => { setAdding(!adding); setFeedback('') }}>{adding ? <X size={15}/> : <Plus size={15}/>}{adding ? 'Cancel' : 'Add department'}</button></div>
    {adding && <form className="department-form admin-fields" onSubmit={add}><label>Department name<input autoFocus required maxLength={100} name="name"/></label>
      <label>Service category<select name="category">{categories.map(c => <option key={c}>{c}</option>)}</select></label><button className="primary" disabled={busy}>Save department</button></form>}
    <div className="table-scroll"><table className="departments"><thead><tr><th>Department</th><th>Open work</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>{data.organizations.map(org => <tr key={org.id}><td><strong>{org.name}</strong><small>{org.category}</small></td><td className="reference">{data.complaints.filter(c => isActiveComplaint(c) && c.assigned_organization_id === org.id).length}</td>
      <td><span className={'badge '+(org.is_active ? 'resolved':'neutral')}><i/>{org.is_active ? 'Active':'Inactive'}</span></td>
      <td><button disabled={busy} aria-label={(org.is_active ? 'Deactivate ' : 'Activate ') + org.name} onClick={() => toggle(org)}>{org.is_active ? 'Deactivate':'Activate'}</button></td></tr>)}</tbody></table></div>
    {feedback && <p className="details" role="status">{feedback}</p>}
  </section>
}
