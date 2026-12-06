import { Building2, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isActiveComplaint } from '../utils/adminWorkflow'

function Stats({items,label}) {
  return <dl className="metrics" aria-label={label}>{items.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
}
export function CitizenProfile({profile,records}) {
  return <><Stats label="Personal complaint statistics" items={[
    ['Reports filed',records.length],['Open',records.filter(isActiveComplaint).length],
    ['Needs your reply',records.filter(c=>c.status==='Needs More Information').length],['Resolved',records.filter(c=>c.status==='Resolved').length]
  ]}/><section className="panel profile-panel"><div className="panel-heading"><h2><UserRound size={18}/>{profile.full_name}</h2></div>
    <dl className="details"><dt>Email</dt><dd>{profile.email}</dd><dt>Account type</dt><dd>Citizen / Requester</dd>
    <dt>Member since</dt><dd><time dateTime={profile.created_at}>{profile.created_at.slice(0,10)}</time></dd></dl>
    <div className="intake-footer"><Link className="text-link" to="/queue">View my complaints</Link></div></section></>
}
export function OrganizationProfile({team,profile}) {
  if(!team) return <p className="panel empty">No department is linked to this account.</p>
  return <section className="panel profile-panel"><div className="panel-heading"><h2><Building2 size={18}/>{team.name}</h2>
    <span className={'badge '+(team.is_active?'resolved':'neutral')}>{team.is_active?'Active':'Inactive'}</span></div>
    <dl className="details"><dt>Service category</dt><dd>{team.category}</dd><dt>Description</dt><dd>{team.description || 'No description provided'}</dd>
      <dt>Contact email</dt><dd>{team.contact_email || 'No contact email provided'}</dd><dt>Account</dt><dd>{profile.full_name}</dd></dl></section>
}
export function OrganizationStats({records}) {
  const count=status=>records.filter(r=>r.status===status).length
  const resolved=count('Resolved')
  return <div><Stats label="Organization performance statistics" items={[
    ['Assigned',count('Assigned')],['In progress',count('In Progress')],['Resolved',resolved],
    ['Completion rate',(records.length?Math.round(100*resolved/records.length):0)+'%']
  ]}/><p className="metric-note">Completion rate is verified repairs divided by all complaints assigned to this department.</p></div>
}
