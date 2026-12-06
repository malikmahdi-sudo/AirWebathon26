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
  if (action === 'reopen') {
    if (item.status!=='Assigned' || !remarks || remarks.length>1000) throw new Error('Select an assigned complaint and explain the reassignment.')
    item.assigned_organization_id=null
    transition('Under Review',remarks)
    return data
  }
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

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
export const isEmail = value => emailPattern.test(value) && value.length <= 200

// Local twin of resolveai_workspace.manage_department (migration 006).
export function applyDepartment(data, actor, department) {
  if (actor.role !== 'admin') throw new Error('Select an operations admin account.')
  if (['add', 'update'].includes(department.action)) {
    const name = (department.name || '').trim()
    const description = (department.description || '').trim() || null
    const contact = (department.contact_email || '').trim().toLowerCase() || null
    if (!name || name.length > 100 || !categories.includes(department.category)) throw new Error('Enter a department name and service category.')
    if (description && description.length > 500) throw new Error('Keep the description within 500 characters.')
    if (contact && !isEmail(contact)) throw new Error('Enter a valid contact email.')
    if (data.organizations.some(o => o.id !== department.id && o.name.toLowerCase() === name.toLowerCase())) throw new Error('Department name already exists.')
    if (department.action === 'add') data.organizations.push({ id: department.id, name, category: department.category, description,
      contact_email: contact, is_active: true, created_at: new Date().toISOString() })
    else {
      const org = data.organizations.find(o => o.id === department.id)
      if (!org) throw new Error('Unknown department.')
      Object.assign(org, { name, category: department.category, description, contact_email: contact })
    }
  } else {
    const org = data.organizations.find(o => o.id === department.id)
    if (!org || department.action !== 'set_active' || typeof department.active !== 'boolean') throw new Error('Invalid department update.')
    org.is_active = department.active
  }
  return data
}

// Local twin of resolveai_workspace.manage_account. A pending invitation is claimed when
// someone registers with that email (browser-local accounts) or confirms it (Supabase).
export function applyAccount(data, actor, change) {
  if (actor.role !== 'admin') throw new Error('Operations admin required.')
  data.account_invites ||= []
  const email = (change.email || '').trim().toLowerCase()
  let { role, organization_id: team } = change
  if (['invite', 'set_role'].includes(change.action)) {
    if (!['citizen', 'organization', 'admin'].includes(role) || (change.action === 'invite' && role === 'citizen')) throw new Error('Choose an organization or admin role.')
    if (role === 'organization' && !data.organizations.some(o => o.id === team && o.is_active)) throw new Error('Choose an active department for an organization account.')
    if (role !== 'organization') team = null
  }
  if (change.action === 'invite') {
    const name = (change.full_name || '').trim()
    if (!isEmail(email)) throw new Error('Enter a valid email address.')
    if (!name || name.length > 100) throw new Error("Enter the person's name.")
    const existing = data.profiles.find(p => p.email.toLowerCase() === email)
    if (existing) {
      if (existing.id === actor.id) throw new Error('You cannot change your own role.')
      Object.assign(existing, { role, organization_id: team, updated_at: new Date().toISOString() })
    } else {
      data.account_invites = data.account_invites.filter(i => i.email !== email)
      data.account_invites.unshift({ email, full_name: name, role, organization_id: team, invited_by: actor.id, created_at: new Date().toISOString() })
    }
  } else if (change.action === 'revoke_invite') {
    data.account_invites = data.account_invites.filter(i => i.email !== email)
  } else if (change.action === 'set_role') {
    const target = data.profiles.find(p => p.id === change.profile_id)
    if (!target) throw new Error('Unknown account.')
    if (target.id === actor.id) throw new Error('You cannot change your own role.')
    Object.assign(target, { role, organization_id: team, updated_at: new Date().toISOString() })
  } else throw new Error('Unknown account action.')
  return data
}
