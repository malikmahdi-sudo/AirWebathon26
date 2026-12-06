export const categories = ['Water and Sanitation', 'Waste Management', 'Electrical', 'Roads and Facilities', 'General Facilities']
export const priorities = ['Low', 'Medium', 'High']
export const isActiveComplaint = item => !['Resolved', 'Rejected'].includes(item.status)

const targets = {
  triage: 'Under Review', assign: 'Assigned', reject: 'Rejected',
  request_info: 'Needs More Information', approve: 'Resolved', return: 'In Progress'
}

export function applyReview(data, actor, original, decision) {
  if (actor.role !== 'admin') throw new Error('Select an operations admin account.')
  const item = data.complaints.find(c => c.id === original.id)
  if (!item || item.updated_at !== original.updated_at) throw new Error('Record changed. Refresh before reviewing.')
  const { action, category, priority, organization_id } = decision
  const remarks = decision.remarks.trim()
  const verification = ['approve', 'return'].includes(action)
  const routing = ['assign', 'triage'].includes(action)
  const intake = ['Submitted', 'Under Review'].includes(item.status) || (item.status === 'Assigned' && action === 'assign')
  if (!Object.hasOwn(targets, action) || !(verification ? item.status === 'Resolution Submitted' : intake))
    throw new Error('Decision unavailable at this stage.')
  if ((!routing && !remarks) || remarks.length > 1000) throw new Error('Enter decision remarks of up to 1000 characters.')
  if (routing && (!categories.includes(category) || !priorities.includes(priority) || !decision.summary.trim() || decision.summary.length > 240))
    throw new Error('Check category, priority and summary.')
  const team = data.organizations.find(o => o.id === organization_id && o.is_active)
  if (action === 'assign' && (!team || team.id === item.assigned_organization_id)) throw new Error('Select a different active department.')

  function transition(status, note) {
    const stamp = new Date(Math.max(Date.now(), Date.parse(item.updated_at) + 1)).toISOString()
    data.complaint_updates.push({ id: crypto.randomUUID(), complaint_id: item.id, updated_by: actor.id,
      previous_status: item.status, new_status: status, remarks: note, created_at: stamp })
    item.status = status
    item.updated_at = stamp
  }

  if (item.status === 'Submitted' || item.status === 'Assigned') {
    const previous = data.organizations.find(o => o.id === item.assigned_organization_id)
    transition('Under Review', previous ? 'Reopened assignment from ' + previous.name + '.' : 'Operations review opened.')
  }
  if (routing) {
    item.ai_category ??= item.category
    item.ai_priority ??= item.priority
    Object.assign(item, { category, priority, confirmed_summary: decision.summary.trim() })
  }
  if (action === 'assign') item.assigned_organization_id = team.id
  const messages = { assign: 'Assigned to ' + team?.name + '.', triage: 'Triage confirmed.',
    approve: 'Resolution approved.', return: 'Evidence returned for further work.' }
  transition(targets[action], [messages[action], routing && (category + ', ' + priority + ' priority.'), remarks].filter(Boolean).join(' '))
  return data
}

export function applyDepartment(data, actor, department) {
  if (actor.role !== 'admin') throw new Error('Select an operations admin account.')
  if (department.action === 'add') {
    const name = department.name.trim()
    if (!name || name.length > 100 || !categories.includes(department.category)) throw new Error('Enter a department name and service category.')
    if (data.organizations.some(o => o.name.toLowerCase() === name.toLowerCase())) throw new Error('Department name already exists.')
    data.organizations.push({ id: department.id, name, category: department.category, description: null,
      contact_email: null, is_active: true, created_at: new Date().toISOString() })
  } else {
    const org = data.organizations.find(o => o.id === department.id)
    if (!org || department.action !== 'set_active' || typeof department.active !== 'boolean') throw new Error('Invalid department update.')
    org.is_active = department.active
  }
  return data
}
