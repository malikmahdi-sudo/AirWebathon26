import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, Building2, ClipboardList, Globe2, Layers3, Wrench } from 'lucide-react'
import { rpc, fallbackReason, isSupabaseConfigured } from '../../lib/supabase'
import { readLocalBoard, boardKey } from '../../utils/publicIssues'
import { StatusBadge } from '../../components/StatusBadge'

const portals = [
  { role:'citizen', name:'Citizen / Requester', action:'Report a facility issue and track the repair.', icon:ClipboardList },
  { role:'admin', name:'Operations Admin', action:'Route requests and verify completed work.', icon:Building2 },
  { role:'organization', name:'Field Organization', action:'Manage assigned work and submit repair evidence.', icon:Wrench }
]

export function PublicHeader() {
  return <header className="public-header"><Link to="/" className="public-brand"><span className="logo"><Layers3 size={22}/></span>ResolveAI</Link>
    <nav aria-label="Public navigation"><Link to="/about">About</Link><Link to="/login">Log in</Link><Link to="/community-issues"><Globe2 size={16}/>Public issues board</Link></nav></header>
}

export function Landing() {
  return <div className="public-site"><PublicHeader/><main className="public-main">
    <section className="landing-hero"><div className="landing-copy"><div className="eyebrow"><span/>FACILITIES OPERATIONS</div>
      <h1>Report.<br/>Route.<br/><em>Resolve.</em></h1>
      <p>From the first maintenance report to the verified repair. One shared workspace for universities, housing societies, and commercial campuses.</p>
      <a className="hero-action" href="#portals">Choose your portal <ArrowRight size={17}/></a>
    </div><div className="campus-photo"><img src="/campus.jpg" alt="University campus buildings and landscaped grounds" fetchPriority="high"/></div></section>
    <section className="portal-section" id="portals"><div className="portal-heading"><h2>{isSupabaseConfigured ? 'Sign in to your portal' : 'Explore the sample portals'}</h2>
      {isSupabaseConfigured && <p>No account yet? <Link className="text-link" to="/portal/citizen?sample=1">Explore the sample workspace</Link>. It runs only in your browser.</p>}</div>
      <div className="portal-links">{portals.map(({role,name,action,icon:Icon})=><Link key={role} to={isSupabaseConfigured ? '/login?role='+role : '/portal/'+role}><div><Icon size={21}/><ArrowUpRight size={18}/></div><h3>{name}</h3><p>{action}</p></Link>)}</div>
    </section>
    </main></div>
}

export function CommunityIssues() {
  const [params]=useSearchParams()
  const localAccounts=params.get('workspace')==='local'
  const sample=params.get('workspace')==='sample'
  const [result,setResult] = useState({state:'loading',rows:[]})
  const [attempt,setAttempt] = useState(0)
  const [status,setStatus] = useState('')
  useEffect(()=>{
    const controller = new AbortController()
    async function load() {
      setResult({state:'loading',rows:[]})
      if (!isSupabaseConfigured || localAccounts || sample) { setResult({state:'sample',rows:readLocalBoard(localAccounts)}); return }
      try {
        const rows = await rpc('resolveai_community_issues',{},controller.signal)
        if (!controller.signal.aborted) setResult({state:'live',rows})
      } catch (error) {
        if (controller.signal.aborted) return
        if (error.code==='PGRST202') setResult({state:'error',rows:[],message:'The public board needs migration 006 in Supabase.'})
        else setResult(fallbackReason(error) ? {state:'sample',rows:readLocalBoard(),offline:true} : {state:'error',rows:[]})
      }
    }
    load()
    const retry = ()=>setAttempt(a=>a+1)
    window.addEventListener('online',retry)
    const changed=e=>{if(e.key===(localAccounts?boardKey+'.accounts':boardKey)) retry()}
    window.addEventListener('storage',changed)
    return ()=>{controller.abort();window.removeEventListener('online',retry);window.removeEventListener('storage',changed)}
  },[attempt,localAccounts,sample])
  const rows = result.rows.filter(row=>!status || row.current_status === status)
  return <div className="public-site"><PublicHeader/><main className="public-main board-main">
    <div className="eyebrow"><span/>NORTHGATE CAMPUS</div><h1>Community issues</h1>
    <p className="board-intro">Reviewed, anonymized facility reports and their live repair status. Names, contact details, exact locations, photos and internal remarks are never shown.</p>
    <section className="panel public-board"><div className="panel-heading"><h2>Public issues board</h2>
    <select aria-label="Filter public issues by status" value={status} onChange={e=>setStatus(e.target.value)}><option value="">All statuses</option>{[...new Set(result.rows.map(r=>r.current_status))].map(s=><option key={s}>{s}</option>)}</select></div>
    {result.state==='sample' && <p className="board-notice">{result.offline ? 'The live board is unreachable, so this is the sample board from this browser.' : 'Showing the sample board stored in this browser.'} {isSupabaseConfigured && (result.offline ? <button onClick={()=>setAttempt(a=>a+1)}>Retry live board</button> : <Link className="text-link" to="/community-issues">View the live board</Link>)}</p>}
    {result.state==='live' && <p className="board-notice">Live board. <Link className="text-link" to="/community-issues?workspace=sample">View the sample board</Link></p>}
    {result.state==='error' ? <p role="alert" className="empty">{result.message || 'The public board could not be loaded.'} <button onClick={()=>setAttempt(a=>a+1)}>Retry</button></p> :
    result.state==='loading' ? <p className="empty" role="status">Loading public issues…</p> :
    rows.length ? <div className="table-scroll"><table><thead><tr>{['Anonymized summary','Category','Generalized location','Priority','Submission date','Current status'].map(label=><th key={label}>{label}</th>)}</tr></thead>
    <tbody>{rows.map((row,i)=><tr key={i}><td data-label="Summary"><strong>{row.anonymized_summary}</strong></td><td data-label="Category">{row.category}</td><td data-label="Location">{row.generalized_location}</td><td data-label="Priority">{row.priority}</td><td data-label="Submitted"><time>{row.submission_date.slice(0,10)}</time></td><td data-label="Status"><StatusBadge status={row.current_status}/></td></tr>)}</tbody></table></div> :
    <p className="empty">No published issues match this view.</p>}</section></main></div>
}

export function About() {
  return <div className="public-site"><PublicHeader/><main className="public-main about-page"><div className="eyebrow"><span/>ABOUT RESOLVEAI</div><h1>From report to verified repair</h1>
    <p className="board-intro">A resident reports a leak. A supervisor changes shift. When the report and the repair photo live in different chats, the next person has to start asking questions again.</p>
    <section className="panel"><div className="panel-heading"><h2>How the work moves</h2></div><ol className="details workflow-list">
      <li><strong>Report the issue.</strong> A requester describes the problem and its location. Triage suggests a priority and a registered department.</li>
      <li><strong>Give one team ownership.</strong> Operations reviews the suggestion. The assigned team records progress and submits evidence of the repair.</li>
      <li><strong>Verify the outcome.</strong> Operations checks the evidence. The requester sees the decision, and a reviewed update can appear on the public board.</li></ol></section>
    <h2>One reference across shifts</h2><p>Universities, housing societies and commercial campuses can track the responsible team, spot repeated issues and check completed work. Residents can follow public repairs while their own report details stay private.</p>
    <Link className="hero-action" to="/register">Create a requester account <ArrowRight size={16}/></Link></main></div>
}
