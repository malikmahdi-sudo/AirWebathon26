import { useState } from 'react'
import { MailPlus, Network, Pencil, Plus, UserCog, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAccount } from '../../context/AccountContext'
import { categories, isActiveComplaint } from '../../utils/adminWorkflow'
import { roleLabels } from '../../components/Sidebar'

function DepartmentForm({ org, save, cancel, busy }) {
  return <form className="department-form admin-fields" onSubmit={e => { e.preventDefault(); save(Object.fromEntries(new FormData(e.currentTarget))) }}>
    <label>Department name<input autoFocus required maxLength={100} name="name" defaultValue={org?.name}/></label>
    <label>Service category<select name="category" defaultValue={org?.category}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
    <label>Contact email<input type="email" maxLength={200} name="contact_email" defaultValue={org?.contact_email || ''}/></label>
    <label className="wide">Description<textarea rows={2} maxLength={500} name="description" defaultValue={org?.description || ''}/></label>
    <div className="review-actions"><button className="primary" disabled={busy}>{org ? 'Save changes' : 'Save department'}</button>{cancel && <button type="button" onClick={cancel}>Cancel</button>}</div>
  </form>
}

export function Organizations() {
  const { data, manageDepartment, busy } = useApp()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState(null)
  const [feedback, setFeedback] = useState('')
  async function add(fields) {
    try {
      await manageDepartment({ action:'add', id:crypto.randomUUID(), ...fields })
      setAdding(false); setFeedback(fields.name.trim() + ' added.')
    } catch (err) { setFeedback(err.message) }
  }
  async function update(org, fields) {
    try {
      await manageDepartment({ action:'update', id:org.id, ...fields })
      setEditing(null); setFeedback(fields.name.trim() + ' updated.')
    } catch (err) { setFeedback(err.message) }
  }
  async function toggle(org) {
    try {
      await manageDepartment({ action:'set_active', id:org.id, active:!org.is_active })
      setFeedback(org.name + (org.is_active ? ' deactivated.' : ' activated.'))
    } catch (err) { setFeedback(err.message) }
  }
  return <><section className="panel"><div className="panel-heading"><h2><Network size={18}/>Registered departments</h2>
    <button disabled={busy} onClick={() => { setAdding(!adding); setEditing(null); setFeedback('') }}>{adding ? <X size={15}/> : <Plus size={15}/>}{adding ? 'Cancel' : 'Add department'}</button></div>
    {adding && <DepartmentForm save={add} busy={busy}/>}
    <div className="table-scroll"><table className="departments"><thead><tr><th>Department</th><th>Contact</th><th>Open work</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>{data.organizations.map(org => editing === org.id ?
      <tr key={org.id}><td colSpan={5}><DepartmentForm org={org} busy={busy} save={fields => update(org, fields)} cancel={() => setEditing(null)}/></td></tr> :
      <tr key={org.id}><td><strong>{org.name}</strong><small>{org.category}{org.description ? ' · ' + org.description : ''}</small></td>
      <td>{org.contact_email ? <a className="text-link" href={'mailto:' + org.contact_email}>{org.contact_email}</a> : <small>None</small>}</td>
      <td className="reference">{data.complaints.filter(c => isActiveComplaint(c) && c.assigned_organization_id === org.id).length}</td>
      <td><span className={'badge '+(org.is_active ? 'resolved':'neutral')}><i/>{org.is_active ? 'Active':'Inactive'}</span></td>
      <td className="row-actions"><button disabled={busy} aria-label={'Edit ' + org.name} onClick={() => { setEditing(org.id); setAdding(false); setFeedback('') }}><Pencil size={14}/>Edit</button>
        <button disabled={busy} aria-label={(org.is_active ? 'Deactivate ' : 'Activate ') + org.name} onClick={() => toggle(org)}>{org.is_active ? 'Deactivate':'Activate'}</button></td></tr>)}</tbody></table></div>
    {feedback && <p className="details" role="status">{feedback}</p>}
  </section>
  <StaffAccounts/></>
}

function StaffAccounts() {
  const { data, profile, manageAccount, busy, mode } = useApp()
  const { account } = useAccount()
  const [role, setRole] = useState('organization')
  const [feedback, setFeedback] = useState('')
  const staff = data.staff || data.profiles.filter(p => p.role !== 'citizen')
  const invites = data.account_invites || []
  const teams = data.organizations.filter(o => o.is_active)
  const teamName = id => data.organizations.find(o => o.id === id)?.name
  async function run(change, message) {
    try { await manageAccount(change); setFeedback(message); return true } catch (err) { setFeedback(err.message); return false }
  }
  async function invite(e) {
    e.preventDefault()
    const form = e.currentTarget
    const fields = Object.fromEntries(new FormData(form))
    const email = fields.email.trim()
    const existing = staff.some(p => p.email?.toLowerCase() === email.toLowerCase())
    if (await run({ action:'invite', ...fields, role }, existing ? 'Role updated for ' + email + '.' :
      'Invitation saved. ' + email + (mode === 'live' ? ' gets this role after signing up and confirming the address.' : ' gets this role when registering in this browser.'))) form.reset()
  }
  return <section className="panel staff-panel"><div className="panel-heading"><h2><UserCog size={18}/>Staff accounts</h2><span className="count">{staff.length}</span></div>
    <div className="details"><p>Invite department staff or another operations admin by email. If the address already has an account, its role changes now. Otherwise the role is applied when that person {mode === 'live' ? 'signs up and confirms the email' : 'registers'}.</p>
    {!account && <small>In the sample workspace invitations are saved, but the role switcher keeps its fictional accounts.</small>}</div>
    <form className="department-form admin-fields" onSubmit={invite}>
      <label>Full name<input required maxLength={100} name="full_name"/></label>
      <label>Email<input required type="email" maxLength={200} name="email"/></label>
      <label>Role<select value={role} onChange={e => setRole(e.target.value)}><option value="organization">Field Organization</option><option value="admin">Operations Admin</option></select></label>
      {role === 'organization' && <label>Department<select required name="organization_id" defaultValue=""><option value="" disabled>Choose a department</option>{teams.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>}
      <div className="review-actions"><button className="primary" disabled={busy}><MailPlus size={15}/>Save invitation</button></div>
    </form>
    <div className="table-scroll"><table className="departments staff-table"><thead><tr><th>Person</th><th>Role</th><th>Department</th><th>Action</th></tr></thead><tbody>
      {staff.map(p => <tr key={p.id}><td><strong>{p.full_name}</strong><small>{p.email}</small></td><td>{roleLabels[p.role]}</td><td>{teamName(p.organization_id) || '—'}</td>
        <td>{p.id === profile.id ? <small>You</small> : <button disabled={busy} aria-label={'Remove staff access for ' + p.full_name}
          onClick={() => run({ action:'set_role', profile_id:p.id, role:'citizen' }, p.full_name + ' is now a requester account.')}>Remove staff access</button>}</td></tr>)}
      {invites.map(i => <tr key={i.email}><td><strong>{i.full_name}</strong><small>{i.email}</small></td><td>{roleLabels[i.role]} <span className="badge progress"><i/>Invited</span></td><td>{teamName(i.organization_id) || '—'}</td>
        <td><button disabled={busy} aria-label={'Revoke invitation for ' + i.email} onClick={() => run({ action:'revoke_invite', email:i.email }, 'Invitation for ' + i.email + ' revoked.')}>Revoke</button></td></tr>)}
    </tbody></table></div>
    {feedback && <p className="details" role="status">{feedback}</p>}
  </section>
}
