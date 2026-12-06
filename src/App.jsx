import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Activity, ArrowRight, CheckCheck, ChevronRight, CircleCheck, CircleDot, ClipboardList, Database, HardDrive, Search, SlidersHorizontal, TriangleAlert, Wrench } from 'lucide-react'
import { useApp } from './context/AppContext'
import { useAccount } from './context/AccountContext'
import { CitizenProfile, OrganizationProfile, OrganizationStats } from './pages/Profiles'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { ComplaintInspector, dateLabel, Timeline } from './components/ComplaintInspector'
import { SubmitComplaint } from './pages/citizen/SubmitComplaint'
import { AdminMetrics, Analytics } from './pages/admin/Analytics'
import { Organizations } from './pages/admin/Organizations'
import { priorities } from './utils/adminWorkflow'
import { StatusBadge as Badge } from './components/StatusBadge'

const statusNames = ['Submitted','Under Review','Assigned','In Progress','Resolution Submitted','Resolved','Rejected','Needs More Information']
const pageNames = { '/queue': 'Complaint queue', '/activity': 'Activity log', '/organizations': 'Organizations' }

function Metrics({ records }) {
  const metrics = [
    ['Total complaints', records.length, ClipboardList, 'neutral'],
    ['In progress', records.filter(c => c.status === 'In Progress').length, Wrench, 'progress'],
    ['High priority', records.filter(c => c.priority === 'High').length, TriangleAlert, 'urgent'],
    ['Resolved', records.filter(c => c.status === 'Resolved').length, CircleCheck, 'resolved']
  ]
  return <dl className="metrics">{metrics.map(([label, value, Icon, tone]) => <div key={label}><dt><Icon size={16} className={tone}/>{label}</dt><dd>{String(value).padStart(2,'0')}</dd></div>)}</dl>
}

function Queue({ overview, records, selected, choose, verification }) {
  const { profile, data } = useApp()
  const requester = profile.role === 'citizen'
  const admin = profile.role === 'admin'
  const department = c => data.organizations.find(org => org.id === c.assigned_organization_id)?.name || 'Awaiting assignment'
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [org, setOrg] = useState('')
  const list = records.filter(c => (!status || status === c.status) && (!priority || c.priority === priority) &&
    (!org || (c.assigned_organization_id || 'unassigned') === org) &&
    [c.title,c.reference_number,c.location_text,department(c)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="panel queue"><div className="panel-heading"><h2><ClipboardList size={18}/>{overview ? 'Complaint queue' : 'Complaints'} <span className="count">{list.length}</span></h2>
    {requester ? <Link className="text-link" to="/submit">Submit complaint <ArrowRight size={14}/></Link> : overview && <Link className="text-link" to="/queue">Full queue <ArrowRight size={14}/></Link>}</div>
    <div className="filters"><label className="search"><Search size={16}/><input aria-label="Search complaints" placeholder="Search complaints…" value={query} onChange={e => setQuery(e.target.value)}/></label>
      {!verification && <label className="select-box"><SlidersHorizontal size={15}/><select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statusNames.map(s => <option key={s}>{s}</option>)}</select></label>}
      {admin && <><select aria-label="Filter by priority" value={priority} onChange={e=>setPriority(e.target.value)}><option value="">All priorities</option>{priorities.map(p=><option key={p}>{p}</option>)}</select>
      <select aria-label="Filter by organization" value={org} onChange={e=>setOrg(e.target.value)}><option value="">All departments</option><option value="unassigned">Unassigned</option>{data.organizations.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></>}</div>
    <div className="table-scroll"><table><thead><tr><th>Reference</th><th>Complaint</th><th>Priority</th><th>Status</th>{(requester || admin) && <th>Assigned department</th>}<th aria-label="Open complaint"/></tr></thead>
      <tbody>{list.map(c => <tr key={c.id} className={selected === c.id ? 'selected' : ''} onClick={() => choose(c.id)}>
        <td className="reference"><button id={'ref-'+c.id} className="ref-link" onClick={e=>{e.stopPropagation();choose(c.id)}}>{c.reference_number}</button></td><td><button className="record-title" onClick={e => { e.stopPropagation(); choose(c.id) }}>{c.title}</button><small>{c.location_text}</small></td>
        <td><span className={'priority ' + c.priority.toLowerCase()}><i/>{c.priority}</span></td><td><Badge status={c.status}/></td>{(requester || admin) && <td className="queue-team">{department(c)}</td>}<td><ChevronRight size={14}/></td>
      </tr>)}</tbody></table></div>
    {!list.length && <p className="empty">{verification && !records.length ? 'No resolutions await verification.' : 'No complaints match this view.'} {Boolean(status || query || priority || org) && <button onClick={() => { setQuery(''); setStatus(''); setOrg(''); setPriority('') }}>Clear filters</button>}</p>}
    <footer className="table-footer">{list.length} of {records.length} complaints<span>Latest update first</span></footer>
  </section>
}

function Workspace() {
  const { data, mode, profile, reason, error, reload } = useApp()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  useEffect(() => {
    const escape = e => { if (e.key === 'Escape') setMenu(false) }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [])
  const records = [...data.complaints].sort((a,b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const history=profile.role==='organization' && pathname==='/activity'
  const verification = pathname === '/verification'
  const queued = verification ? records.filter(c => c.status === 'Resolution Submitted') : history ? records.filter(c=>['Resolution Submitted','Resolved'].includes(c.status)) : records
  const selected = queued.find(c => c.id === params.get('record'))
  const returnFocus = useRef(null)
  useLayoutEffect(() => {
    if (!selected && returnFocus.current) {
      document.getElementById('ref-'+returnFocus.current)?.focus()
      returnFocus.current = null
    }
  }, [selected])
  const verified = verification && !selected && records.find(c => c.id === params.get('record') && ['Resolved','In Progress'].includes(c.status))
  const citizenPages = { '/queue': 'My complaints', '/submit': 'Submit complaint', '/profile':'Citizen profile' }
  const admin = profile.role === 'admin'
  const adminPages = { '/queue':'All complaints', '/verification':'Resolution verification', '/analytics':'Analytics' }
  const fieldPages = { '/queue':'Assigned complaints', '/activity':'Work history', '/organization-profile':'Organization profile' }
  const team = data.organizations.find(o=>o.id===profile.organization_id)
  const {account}=useAccount()
  const overview = pathname === '/portal/' + profile.role
  const title = overview ? 'Overview' : (admin && adminPages[pathname]) || (profile.role === 'citizen' && citizenPages[pathname]) || (profile.role === 'organization' && fieldPages[pathname]) || pageNames[pathname]
  if (!title || (pathname === '/organizations' && profile.role !== 'admin')) return <Navigate to={'/portal/'+profile.role} replace/>
  const latest = [...data.complaint_updates].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  return <div className="shell">
    <Sidebar open={menu} close={() => setMenu(false)}/>
    <div className="workarea"><TopBar title={title} openNav={() => setMenu(true)} clearSelection={role => navigate(overview || (role && role !== profile.role) ? '/portal/' + (role || profile.role) : pathname, { replace: true })}/>
      <main><div className="page-heading"><div><div className="eyebrow"><span/> NORTHGATE CAMPUS</div><h1>{overview ? (profile.role === 'admin' ? 'Operations overview' : profile.role === 'citizen' ? 'Requester overview' : 'Field overview') : title}</h1></div>
        <span className="source" title={reason || mode}>{mode === 'live' ? <Database size={14}/> : <HardDrive size={14}/>}
          {({live:account?'Supabase account':'Supabase demo', local:account?'Browser-local account':'Sample workspace', cached:'Offline · read only',loading:'Connecting…', error:'Connection error'})[mode]}</span></div>
      {error && <div role="alert" className="error-box">{error} <button onClick={reload}>Retry connection</button></div>}
      {mode === 'loading' ? <div role="status" className="panel empty">Loading workspace…</div> : mode !== 'error' && <>
        {admin && (overview || pathname === '/analytics') && <AdminMetrics records={records}/>}
        {overview && profile.role==='citizen' && <Metrics records={records}/>}
        {(overview || history) && profile.role==='organization' && <OrganizationStats records={records}/>}
        {pathname==='/profile' && <CitizenProfile profile={profile} records={records}/>}
        {pathname === '/submit' && <SubmitComplaint/>}
        {pathname === '/organization-profile' && <OrganizationProfile team={team} profile={profile}/>}
        {verified && <p role="status" className="verification-result"><Link to={'/queue?record=' + verified.id}>{verified.reference_number}</Link> · {verified.status === 'Resolved' ? 'Resolution approved' : 'Returned for further work'}</p>}
        {(overview || pathname === '/queue' || verification || history) && <div className={'queue-layout' + (selected ? ' inspecting' : '')}>
          <Queue key={pathname} overview={overview} records={queued} verification={verification} selected={selected?.id} choose={id => setParams({record:id})}/>
          {selected && <ComplaintInspector key={selected.id} record={selected} close={() => {
            returnFocus.current = selected.id
            setParams({})
          }}/>}
        </div>}
        {admin && ((overview && !selected) || pathname === '/analytics') && <Analytics records={records}/>}
        {overview && !admin && !selected && <div className="overview-lower"><section className="panel"><div className="panel-heading"><h2><Activity size={18}/>Recent activity</h2><Link to="/activity" className="text-link">{profile.role==='organization' ? 'Work history' : 'View log'} <ArrowRight size={14}/></Link></div><div className="details"><Timeline updates={latest.slice(0,3)} profiles={data.profiles}/>{!latest.length && <p>No activity yet.</p>}</div></section>
          <section className="panel"><div className="panel-heading"><h2><CircleDot size={18}/>Queue by priority</h2></div><div className="details bars">{['High','Medium','Low'].map(p => { const total = records.filter(c => c.priority === p).length; return <div key={p}><label>{p}<strong>{total}</strong></label><div className="bar"><div className={p.toLowerCase()} style={{width: (100*total/(records.length || 1))+'%'}}/></div></div> })}</div></section></div>}
        {pathname === '/activity' && !history && <section className="panel"><div className="panel-heading"><h2><CheckCheck size={18}/>Complaint history</h2></div><div className="details">{latest.length ? latest.map(row => <div className="event" key={row.id}><Link to={'/queue?record='+row.complaint_id} className="reference">{records.find(c => c.id === row.complaint_id)?.reference_number}</Link><div><strong>{row.remarks}</strong><small>{data.profiles.find(p => p.id === row.updated_by)?.full_name} · {dateLabel(row.created_at)}</small></div><Badge status={row.new_status}/></div>) : <p>No activity yet.</p>}</div></section>}
        {pathname === '/organizations' && <Organizations/>}
      </>}
      </main>
    </div>
  </div>
}
export default function App() {
  const { profile } = useApp()
  return <Workspace key={profile.id}/>
}
