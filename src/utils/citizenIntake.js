export function appendSubmission(data, actorId, id, draft) {
  if (data.complaints.some(record => record.id === id && record.citizen_id === actorId)) return data
  const now = new Date().toISOString()
  const prefix = 'RA-' + now.slice(0, 4) + '-'
  const highest = data.complaints.reduce((max, { reference_number }) => {
    const suffix = reference_number.startsWith(prefix) && reference_number.slice(prefix.length)
    return suffix && /^\d+$/.test(suffix) ? Math.max(max, Number(suffix)) : max
  }, 0)
  const { analysis, photo } = draft
  const organization = data.organizations.find(org => org.is_active && org.id === analysis.suggested_organization_id)
  data.complaints.push({
    id, reference_number: prefix + String(highest + 1).padStart(3, '0'), citizen_id: actorId,
    title: draft.title, description: draft.description, location_text: draft.location,
    category: analysis.category, subcategory: analysis.subcategory, priority: analysis.priority,
    ai_summary: analysis.summary, ai_suggested_organization_id: organization?.id || null,
    assigned_organization_id: null, status: 'Submitted', image_url: photo, latitude: draft.latitude ?? null,
    longitude: draft.longitude ?? null, is_public: false, created_at: now, updated_at: now
  })
  data.complaint_updates.push({ id: crypto.randomUUID(), complaint_id: id, updated_by: actorId,
    previous_status: null, new_status: 'Submitted', remarks: 'Report received for operations review.', created_at: now })
  if (photo) data.complaint_evidence.push({ id: crypto.randomUUID(), complaint_id: id, uploaded_by: actorId,
    evidence_type: 'Complaint', file_url: photo, description: 'Requester photo', created_at: now })
  return data
}

export function approvedEvidence(evidence, complaint, updates, profiles) {
  if (complaint.status !== 'Resolved') return false
  const history = updates.filter(u => u.complaint_id === complaint.id)
  return history.some(approval => approval.previous_status === 'Resolution Submitted' && approval.new_status === 'Resolved' &&
    profiles.some(p => p.id === approval.updated_by && p.role === 'admin') &&
    history.some(submit => submit.previous_status === 'In Progress' && submit.new_status === 'Resolution Submitted' &&
      Date.parse(submit.created_at) >= Date.parse(evidence.created_at) && Date.parse(submit.created_at) <= Date.parse(approval.created_at)) &&
    !history.some(rework => rework.previous_status === 'Resolution Submitted' && rework.new_status === 'In Progress' &&
      Date.parse(rework.created_at) >= Date.parse(evidence.created_at) && Date.parse(rework.created_at) <= Date.parse(approval.created_at)))
}
