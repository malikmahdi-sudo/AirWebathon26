import { useEffect, useState } from 'react'
import { Cpu, LoaderCircle, RefreshCw, Sparkles, ClipboardList, TriangleAlert, ClipboardCheck, CircleCheck, ChartBar, ChartColumn, Network, Layers3 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { isActiveComplaint } from '../../utils/adminWorkflow'
import { ruleInsights, smartInsights } from '../../utils/adminInsights'
import { isGeminiConfigured } from '../../utils/gemini'

export function AdminMetrics({ records }) {
  const active = records.filter(isActiveComplaint)
  const resolved = records.filter(c => c.status === 'Resolved').length
  const metrics = [
    ['Total active', active.length, ClipboardList, 'neutral', 'All open complaints'],
    ['High priority', active.filter(c => c.priority === 'High').length, TriangleAlert, 'urgent', 'Open high-priority complaints'],
    ['Awaiting verification', records.filter(c => c.status === 'Resolution Submitted').length, ClipboardCheck, 'progress', 'Repairs submitted for review'],
    ['Resolution rate', (records.length ? Math.round(100 * resolved / records.length) : 0) + '%', CircleCheck, 'resolved', 'Resolved complaints divided by all complaints']
  ]
  return <dl className="metrics">{metrics.map(([name, value, Icon, tone, description]) => <div key={name} title={description}><dt><Icon size={16} className={tone}/>{name}</dt><dd>{value}</dd></div>)}</dl>
}
function Breakdown({ title, icon: Icon, rows, total }) {
  return <section className="panel breakdown"><div className="panel-heading"><h2><Icon size={17}/>{title}</h2></div>
    <dl className="details">{rows.map(([label, count, tone]) => <div key={label}><dt>{label}</dt><dd>{count}</dd>
      <div className="bar" aria-hidden="true"><div className={tone} style={{ width: (100 * count / (total || 1)) + '%' }}/></div></div>)}</dl></section>
}
// Reports received per day over the last 14 days of activity. Single series, so no legend;
// the title names it. Hover or focus a column for its exact count; a table backs the chart.
function TrendChart({ records }) {
  const [hover, setHover] = useState(null)
  const latest = records.reduce((max, c) => Math.max(max, Date.parse(c.created_at)), Date.now())
  const end = new Date(new Date(latest).toISOString().slice(0, 10) + 'T00:00:00Z')
  const days = Array.from({ length: 14 }, (_, i) => new Date(end.getTime() - (13 - i) * 864e5).toISOString().slice(0, 10))
  const counts = days.map(day => records.filter(c => c.created_at.slice(0, 10) === day).length)
  const top = Math.max(2, ...counts)
  const W = 1100, H = 200, left = 28, bottom = 22, plot = H - bottom - 8, step = (W - left) / days.length, bar = Math.min(32, step - 8)
  const y = n => 8 + plot - (n / top) * plot
  const label = day => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(day))
  const ticks = [0, Math.ceil(top / 2), top]
  return <section className="panel trend-chart"><div className="panel-heading"><h2><ChartColumn size={17}/>Reports received per day</h2>
    <small>Last 14 days · {counts.reduce((a, b) => a + b, 0)} reports</small></div>
    <div className="chart-wrap">
      <svg viewBox={'0 0 ' + W + ' ' + H} role="img" aria-label="Column chart of reports received per day over the last 14 days">
        {ticks.map(t => <g key={t}><line x1={left} x2={W} y1={y(t)} y2={y(t)} className="grid"/><text x={left - 6} y={y(t) + 4} textAnchor="end" className="axis">{t}</text></g>)}
        {days.map((day, i) => { const x = left + i * step + (step - bar) / 2, h = Math.max(0, y(0) - y(counts[i]))
          return <g key={day} tabIndex={0} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
            <rect x={left + i * step} y={8} width={step} height={plot} className="hit"/>
            {h > 0 && <path className={'column' + (hover === i ? ' active' : '')} d={`M${x},${y(0)} V${y(0) - h + 4} q0,-4 4,-4 h${bar - 8} q4,0 4,4 V${y(0)} Z`}/>}
            {(i % 2 === 1 || i === days.length - 1) && <text x={x + bar / 2} y={H - 6} textAnchor="middle" className="axis">{label(day)}</text>}
          </g> })}
        <line x1={left} x2={W} y1={y(0)} y2={y(0)} className="baseline"/>
      </svg>
      {hover !== null && <div className="chart-tip" role="status" style={{ left: ((left + hover * step + step / 2) / W * 100) + '%' }}><strong>{counts[hover]}</strong> {counts[hover] === 1 ? 'report' : 'reports'}<small>{label(days[hover])}</small></div>}
    </div>
    <details className="chart-table"><summary>Show as table</summary><table><thead><tr><th>Date</th><th>Reports</th></tr></thead>
      <tbody>{days.map((d, i) => <tr key={d}><td>{d}</td><td>{counts[i]}</td></tr>)}</tbody></table></details>
  </section>
}

// Gemini writes the insights from aggregated figures; the rule-based insights show at once and stay
// as the fallback. One result is kept per data version so revisiting the page does not re-ask.
let insightCache = { key: null, result: null }
const toneClass = { urgent: 'text-status-urgent', warning: 'text-status-progress', info: 'text-muted' }
function AiInsights({ records, organizations }) {
  const key = records.length + '|' + records.reduce((max, c) => c.updated_at > max ? c.updated_at : max, '') + '|' + organizations.length
  const [result, setResult] = useState(() => insightCache.key === key ? insightCache.result : null)
  const [loading, setLoading] = useState(false)
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (!isGeminiConfigured || (insightCache.key === key && !run)) return
    const controller = new AbortController()
    setLoading(true)
    smartInsights(records, organizations, { signal: controller.signal }).then(next => {
      insightCache = { key, result: next }
      if (!controller.signal.aborted) { setResult(next); setLoading(false) }
    }).catch(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [key, run]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = result || ruleInsights(records, organizations)
  const live = shown.source === 'gemini'
  return <section className="panel insights ai-insights"><div className="panel-heading"><h2><ChartBar size={17}/>AI administrative insights</h2>
    <div className="review-actions">{loading ? <small className="inline-flex items-center gap-1"><LoaderCircle size={12} className="animate-spin"/>Asking Gemini…</small> :
      <small className={'inline-flex items-center gap-1 ' + (live ? 'text-accent-teal' : '')}>{live ? <><Sparkles size={12}/>Gemini Live AI</> : <><Cpu size={12}/>Local Fallback Engine</>}</small>}
      {isGeminiConfigured && <button type="button" disabled={loading} onClick={() => setRun(n => n + 1)} aria-label="Regenerate insights"><RefreshCw size={14}/></button>}</div></div>
    <ul className="details">{shown.insights.map(item => <li key={item.title}><strong className={toneClass[item.tone]}>{item.title}</strong><span>{item.detail}</span></li>)}</ul></section>
}

export function Analytics({ records }) {
  const { data } = useApp()
  const active = records.filter(isActiveComplaint)
  const categories = [...new Set(records.map(c => c.category))].sort()
  const byCategory = categories.map(label => [label,records.filter(c => c.category === label).length,'neutral'])
  const byPriority = ['High','Medium','Low'].map(label => [label,records.filter(c => c.priority === label).length,label.toLowerCase()])
  const workload = data.organizations.map(org => [org.name,active.filter(c => c.assigned_organization_id === org.id).length,'progress'])
  workload.push(['Unassigned',active.filter(c => !c.assigned_organization_id).length,'neutral'])
  return <><AiInsights records={records} organizations={data.organizations}/>
    <TrendChart records={records}/>
    <div className="analytics-grid"><Breakdown title="Complaints by category" icon={Layers3} rows={byCategory} total={records.length}/>
    <Breakdown title="Complaints by priority" icon={ChartBar} rows={byPriority} total={records.length}/>
    <Breakdown title="Open workload by department" icon={Network} rows={workload} total={active.length}/></div></>
}
