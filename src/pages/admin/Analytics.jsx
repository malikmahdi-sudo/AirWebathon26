import { ClipboardList, TriangleAlert, ClipboardCheck, CircleCheck, ChartBar, Network, Layers3 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { isActiveComplaint } from '../../utils/adminWorkflow'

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
export function Analytics({ records }) {
  const { data } = useApp()
  const active = records.filter(isActiveComplaint)
  const categories = [...new Set(records.map(c => c.category))].sort()
  const byCategory = categories.map(label => [label,records.filter(c => c.category === label).length,'neutral'])
  const byPriority = ['High','Medium','Low'].map(label => [label,records.filter(c => c.priority === label).length,label.toLowerCase()])
  const workload = data.organizations.map(org => [org.name,active.filter(c => c.assigned_organization_id === org.id).length,'progress'])
  workload.push(['Unassigned',active.filter(c => !c.assigned_organization_id).length,'neutral'])
  return <div className="analytics-grid"><Breakdown title="Complaints by category" icon={Layers3} rows={byCategory} total={records.length}/>
    <Breakdown title="Complaints by priority" icon={ChartBar} rows={byPriority} total={records.length}/>
    <Breakdown title="Open workload by department" icon={Network} rows={workload} total={active.length}/></div>
}
