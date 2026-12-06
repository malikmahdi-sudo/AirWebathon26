import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Building2, ClipboardList, Globe2, Layers3, Wrench } from 'lucide-react'
import { demoRpc, fallbackReason, isSupabaseConfigured } from '../../lib/supabase'
import { readLocalBoard, boardKey } from '../../utils/publicIssues'
import { StatusBadge } from '../../components/StatusBadge'

const portals = [
  { role:'citizen', name:'Citizen / Requester', action:'Report a facility issue and track the repair.', icon:ClipboardList },
  { role:'admin', name:'Operations Admin', action:'Route requests and verify completed work.', icon:Building2 },
  { role:'organization', name:'Field Organization', action:'Manage assigned work and submit repair evidence.', icon:Wrench }
]

function PublicHeader() {
  return <header className="public-header"><Link to="/" className="public-brand"><span className="logo"><Layers3 size={22}/></span>ResolveAI</Link>
    <nav aria-label="Public navigation"><Link to="/community-issues"><Globe2 size={16}/>Public issues board</Link></nav></header>
}

export function Landing() {
  return <div className="public-site"><PublicHeader/><main className="public-main">
    <section className="landing-hero"><div className="landing-copy"><div className="eyebrow"><span/>FACILITIES OPERATIONS</div>
      <h1>Report.<br/>Route.<br/><em>Resolve.</em></h1>
      <p>From the first maintenance report to the verified repair. One shared workspace for universities, housing societies, and commercial campuses.</p>
      <a className="hero-action" href="#portals">Choose your portal <ArrowRight size={17}/></a>
    </div><div className="campus-photo"><img src="/campus.jpg" alt="University campus buildings and landscaped grounds" fetchPriority="high"/></div></section>
    <section className="portal-section" id="portals"><div className="portal-heading"><h2>Enter your workspace</h2></div>
      <div className="portal-links">{portals.map(({role,name,action,icon:Icon})=><Link key={role} to={'/portal/'+role}><div><Icon size={21}/><ArrowUpRight size={18}/></div><h3>{name}</h3><p>{action}</p></Link>)}</div>
    </section>
    </main></div>
}

export function CommunityIssues() {
  const [result,setResult] = useState({state:'loading',rows:[]})
  const [attempt,setAttempt] = useState(0)
  const [status,setStatus] = useState('')
  useEffect(()=>{
    const controller = new AbortController()
    async function load() {
      setResult({state:'loading',rows:[]})
      if (!isSupabaseConfigured) { setResult({state:'sample',rows:readLocalBoard()}); return }
      try {
        const rows = await demoRpc('community_issues',{},controller.signal)
        if (!controller.signal.aborted) setResult({state:'live',rows})
      } catch (error) {
        if (!controller.signal.aborted) setResult(fallbackReason(error) ? {state:'sample',rows:readLocalBoard()} : {state:'error',rows:[]})
      }
    }
    load()
    const retry = ()=>setAttempt(a=>a+1)
    window.addEventListener('online',retry)
    const changed=e=>{if(e.key===boardKey) retry()}
    window.addEventListener('storage',changed)
    return ()=>{controller.abort();window.removeEventListener('online',retry);window.removeEventListener('storage',changed)}
  },[attempt])
  const rows = result.rows.filter(row=>!status || row.current_status === status)
  return <div className="public-site"><PublicHeader/><main className="public-main board-main">
    <div className="eyebrow"><span/>NORTHGATE CAMPUS</div><h1>Community issues</h1>
    <p className="board-intro">Published facility reports and their current repair status.</p>
    <section className="panel public-board"><div className="panel-heading"><h2>Public issues board</h2>
    <select aria-label="Filter public issues by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{[...new Set(result.rows.map(r=>r.current_status))].map(s=><option key={s}>{s}</option>)}</select></div>
    {result.state==='sample' && <p className="board-notice">Showing the browser-local demo. {isSupabaseConfigured && <button onClick={()=>setAttempt(a=>a+1)}>Retry live board</button>}</p>}
    {result.state==='error' ? <p role="alert" className="empty">The public board could not be loaded. <button onClick={()=>setAttempt(a=>a+1)}>Retry</button></p> :
    result.state==='loading' ? <p className="empty" role="status">Loading public issues…</p> :
    rows.length ? <div className="table-scroll"><table><thead><tr>{['Anonymized summary','Category','Generalized location','Priority','Submission date','Current status'].map(label=><th key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}><td data-label="Summary"><strong>{row.anonymized_summary}</strong></td><td data-label="Category">{row.category}</td><td data-label="Location">{row.generalized_location}</td><td data-label="Priority">{row.priority}</td><td data-label="Submitted"><time>{row.submission_date.slice(0,10)}</time></td><td data-label="Status"><StatusBadge status={row.current_status}/></td></tr>)}</tbody></table></div> :
    <p className="empty">No published issues match this view.</p>}</section></main></div>
}
