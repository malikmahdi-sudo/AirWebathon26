// Local twins of resolveai_workspace.edit_report and withdraw_report (migration 006).
export const editableStatuses = ['Submitted']
export const withdrawableStatuses = ['Submitted', 'Under Review', 'Needs More Information']

function ownRecord(data, actor, original) {
  const item = data.complaints.find(c => c.id === original.id)
  if (actor.role !== 'citizen' || !item || item.citizen_id !== actor.id) throw new Error('Requester does not own this report.')
  if (item.updated_at !== original.updated_at) throw new Error('Report changed. Refresh before continuing.')
  return item
}
const nextStamp = item => new Date(Math.max(Date.now(), Date.parse(item.updated_at) + 1)).toISOString()

export function applyEdit(data, actor, original, draft) {
  const item = ownRecord(data, actor, original)
  if (!editableStatuses.includes(item.status)) throw new Error('Operations has started reviewing this report. Add details when asked instead.')
  if (!draft.title || draft.title.length > 140 || !draft.description || draft.description.length > 4000 || !draft.location || draft.location.length > 200)
    throw new Error('Enter a valid title, description and location.')
  const { analysis } = draft
  const team = data.organizations.find(o => o.is_active && o.id === analysis.suggested_organization_id && o.category === analysis.category)
  const stamp = nextStamp(item)
  Object.assign(item, { title: draft.title, description: draft.description, location_text: draft.location,
    category: analysis.category, subcategory: analysis.subcategory, priority: analysis.priority, ai_summary: analysis.summary,
    ai_suggested_organization_id: team?.id || null, updated_at: stamp })
  data.complaint_updates.push({ id: crypto.randomUUID(), complaint_id: item.id, updated_by: actor.id, previous_status: item.status,
    new_status: item.status, remarks: 'Requester edited the report. Triage was refreshed.', created_at: stamp })
  return data
}

export function applyWithdraw(data, actor, original, reason) {
  const item = ownRecord(data, actor, original)
  const note = (reason || '').trim()
  if (!withdrawableStatuses.includes(item.status)) throw new Error('A department is already working on this report, so it can no longer be withdrawn.')
  if (note.length > 500) throw new Error('Keep the reason within 500 characters.')
  const stamp = nextStamp(item)
  data.complaint_updates.push({ id: crypto.randomUUID(), complaint_id: item.id, updated_by: actor.id, previous_status: item.status,
    new_status: 'Rejected', remarks: ('Withdrawn by the requester. ' + note).trim(), created_at: stamp })
  Object.assign(item, { status: 'Rejected', is_public: false, updated_at: stamp })
  return data
}
