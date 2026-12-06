import { Link, NavLink } from 'react-router-dom'
import { Activity, Building2, ChevronRight, ClipboardList, ClipboardCheck, ChartBar, Layers3, LayoutDashboard, Network, SquarePen, UserRound, X } from 'lucide-react'
import { useApp } from '../context/AppContext'

export const roleLabels = { admin: 'Operations Admin', citizen: 'Citizen/Requester', organization: 'Field Organization' }
export function Sidebar({ open, close }) {
  const { profile } = useApp()
  const links = [['/portal/'+profile.role, LayoutDashboard, 'Overview'], ['/queue', ClipboardList, profile.role === 'citizen' ? 'My complaints' : profile.role === 'organization' ? 'Assigned complaints' : 'Complaint queue'], ['/activity', Activity, 'Activity log']]
  if (profile.role === 'admin') {
    links[1][2] = 'All complaints'
    links.splice(2, 0, ['/verification', ClipboardCheck, 'Resolution verification'], ['/analytics', ChartBar, 'Analytics'])
    links.push(['/organizations', Network, 'Organizations'])
  }
  if (profile.role === 'citizen') links.splice(1, 0, ['/submit', SquarePen, 'Submit complaint'])
  if (profile.role === 'citizen') links.push(['/profile', UserRound, 'Citizen profile'])
  if (profile.role === 'organization') {
    links[2][2] = 'Work history'
    links.push(['/organization-profile', Building2, 'Organization profile'])
  }
  return <>
    {open && <button className="backdrop" aria-label="Close navigation" onClick={close} />}
    <aside className={'sidebar' + (open ? ' open' : '')}>
      <div className="wordmark"><Link to="/" className="brand-home"><span className="logo"><Layers3 size={23} /></span>ResolveAI</Link><button className="mobile-close" aria-label="Close navigation" onClick={close}><X /></button></div>
      <div className="site"><Building2 size={19}/><div><strong>Northgate Campus</strong><small>Facilities workspace</small></div></div>
      <div className="rail-label">WORKSPACE</div>
      <nav aria-label="Workspace navigation">{links.map(([path, Icon, label]) => <NavLink key={path} end to={path} onClick={close}><Icon size={17}/>{label}<ChevronRight className="nav-arrow" size={14}/></NavLink>)}</nav>
      <div className="identity"><span className="avatar">{profile.full_name.split(' ').map(word => word[0]).join('')}</span><div><strong>{profile.full_name}</strong><small>{roleLabels[profile.role]}</small></div></div>
    </aside>
  </>
}
