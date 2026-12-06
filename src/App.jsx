import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Activity, ArrowRight, Building2, CheckCheck, ChevronRight, CircleCheck, CircleDot, ClipboardList, Database, HardDrive, Search, SlidersHorizontal, TriangleAlert, Wrench } from 'lucide-react'
import { useApp } from './context/AppContext'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { ComplaintInspector, dateLabel, Timeline } from './components/ComplaintInspector'
import { SubmitComplaint } from './pages/citizen/SubmitComplaint'

const statusNames = ['Submitted','Under Review','Assigned','In Progress','Resolution Submitted','Resolved','Rejected','Needs More Information']
const pageNames = { '/': 'Overview', '/queue': 'Complaint queue', '/activity': 'Activity log', '/organizations': 'Organizations' }
function Badge({ status }) {
  const tone = status === 'Resolved' ? 'resolved' : ['In Progress','Resolution Submitted'].includes(status) ? 'progress' : ['Rejected','Needs More Information'].includes(status) ? 'urgent' : 'neutral'
  return <span className={'badge ' + tone}><i/>{status}</span>
}

function Metrics({ records }) {
  const metrics = [
    ['Total complaints', records.length, ClipboardList, 'neutral'],
    ['In progress', records.filter(c => c.status === 'In Progress').length, Wrench, 'progress'],
    ['High priority', records.filter(c => c.priority === 'High').length, TriangleAlert, 'urgent'],
    ['Resolved', records.filter(c => c.status === 'Resolved').length, CircleCheck, 'resolved']
  ]
  return <dl className="metrics">{metrics.map(([label, value, Icon, tone]) => <div key={label}><dt><Icon size={16} className={tone}/>{label}</dt><dd>{String(value).padStart(2,'0')}</dd></div>)}</dl>
}

function Queue({ overview, records, selected, choose }) {
  const { profile, data } = useApp()
  const requester = profile.role === 'citizen'
  const department = c => data.organizations.find(org => org.id === c.assigned_organization_id)?.name || 'Awaiting assignment'
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const list = records.filter(c => (!status || status === c.status) && [c.title,c.reference_number,c.location_text,department(c)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="panel queue"><div className="panel-heading"><h2><ClipboardList size={18}/>{overview ? 'Complaint queue' : 'Complaints'} <span className="count">{list.length}</span></h2>
    {requester ? <Link className="text-link" to="/submit">Submit complaint <ArrowRight size={14}/></Link> : overview && <Link className="text-link" to="/queue">Full queue <ArrowRight size={14}/></Link>}</div>
    <div className="filters"><label className="search"><Search size={16}/><input aria-label="Search complaints" placeholder="Search complaints…" value={query} onChange={e => setQuery(e.target.value)}/></label>
      <label className="select-box"><SlidersHorizontal size={15}/><select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option value="">All statuses</option>{statusNames.map(s => <option key={s}>{s}</option>)}</select></label></div>
    <div className="table-scroll"><table><thead><tr><th>Reference</th><th>Complaint</th><th>Priority</th><th>Status</th>{requester && <th>Assigned department</th>}<th aria-label="Open complaint"/></tr></thead>
      <tbody>{list.map(c => <tr key={c.id} className={selected === c.id ? 'selected' : ''} onClick={() => choose(c.id)}>
        <td className="reference">{c.reference_number}</td><td><button className="record-title" onClick={e => { e.stopPropagation(); choose(c.id) }}>{c.title}</button><small>{c.location_text}</small></td>
        <td><span className={'priority ' + c.priority.toLowerCase()}><i/>{c.priority}</span></td><td><Badge status={c.status}/></td>{requester && <td className="queue-team">{department(c)}</td>}<td><ChevronRight size={14}/></td>
      </tr>)}</tbody></table></div>
    {!list.length && <p className="empty">No complaints match this view. {Boolean(status || query) && <button onClick={() => { setQuery(''); setStatus('') }}>Clear filters</button>}</p>}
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
  const selected = records.find(c => c.id === params.get('record'))
  const citizenPages = { '/queue': 'My complaints', '/submit': 'Submit complaint' }
  const title = (profile.role === 'citizen' && citizenPages[pathname]) || pageNames[pathname]
  if (!title || (pathname === '/organizations' && profile.role !== 'admin')) return <Navigate to="/" replace/>
  const overview = pathname === '/'
  const latest = [...data.complaint_updates].sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at))
  return <div className="shell">
    <Sidebar open={menu} close={() => setMenu(false)}/>
    <div className="workarea"><TopBar title={title} openNav={() => setMenu(true)} clearSelection={() => navigate(pathname === '/organizations' ? '/' : pathname, { replace: true })}/>
      <main><div className="page-heading"><div><div className="eyebrow"><span/> NORTHGATE CAMPUS</div><h1>{overview ? (profile.role === 'admin' ? 'Operations overview' : profile.role === 'citizen' ? 'Requester overview' : 'Field overview') : title}</h1></div>
        <span className="source" title={reason || mode}>{mode === 'live' ? <Database size={14}/> : <HardDrive size={14}/>}
          {({live:'Supabase demo', local:'Local demo', loading:'Connecting…', error:'Connection error'})[mode]}</span></div>
      {error && <div role="alert" className="error-box">{error} <button onClick={reload}>Retry connection</button></div>}
      {mode === 'loading' ? <div role="status" className="panel empty">Loading workspace…</div> : mode !== 'error' && <>
        {overview && <Metrics records={records}/>}
        {pathname === '/submit' && <SubmitComplaint/>}
        {(overview || pathname === '/queue') && <div className={'queue-layout' + (selected ? ' inspecting' : '')}>
          <Queue overview={overview} records={records} selected={selected?.id} choose={id => setParams({record:id})}/>
          {selected && <ComplaintInspector key={selected.id} record={selected} close={() => setParams({})}/>}
        </div>}
        {overview && !selected && <div className="overview-lower"><section className="panel"><div className="panel-heading"><h2><Activity size={18}/>Recent activity</h2><Link to="/activity" className="text-link">View log <ArrowRight size={14}/></Link></div><div className="details"><Timeline updates={latest.slice(0,3)} profiles={data.profiles}/>{!latest.length && <p>No activity yet.</p>}</div></section>
          <section className="panel"><div className="panel-heading"><h2><CircleDot size={18}/>Queue by priority</h2></div><div className="details bars">{['High','Medium','Low'].map(p => { const total = records.filter(c => c.priority === p).length; return <div key={p}><label>{p}<strong>{total}</strong></label><div className="bar"><div className={p.toLowerCase()} style={{width: (100*total/(records.length || 1))+'%'}}/></div></div> })}</div></section></div>}
        {pathname === '/activity' && <section className="panel"><div className="panel-heading"><h2><CheckCheck size={18}/>Complaint history</h2></div><div className="details">{latest.length ? latest.map(row => <div className="event" key={row.id}><Link to={'/queue?record='+row.complaint_id} className="reference">{records.find(c => c.id === row.complaint_id)?.reference_number}</Link><div><strong>{row.remarks}</strong><small>{data.profiles.find(p => p.id === row.updated_by)?.full_name} · {dateLabel(row.created_at)}</small></div><Badge status={row.new_status}/></div>) : <p>No activity yet.</p>}</div></section>}
        {pathname === '/organizations' && <section className="panel"><div className="panel-heading"><h2><Building2 size={18}/>Registered teams</h2></div>{data.organizations.map(org => <div className="team" key={org.id}><div><strong>{org.name}</strong><small>{org.description}</small></div><span>{records.filter(c => c.assigned_organization_id === org.id).length} assigned</span></div>)}</section>}
      </>}
      </main>
    </div>
  </div>
}
export default function App() {
  const { profile } = useApp()
  return <Workspace key={profile.id}/>
}
