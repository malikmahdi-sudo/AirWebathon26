export function applyFieldUpdate(data, profile, args) {
  const record = data.complaints.find(item => item.id === args.record_id)
  if (!record || profile.role !== 'organization' || record.assigned_organization_id !== profile.organization_id)
    throw new Error('This complaint is outside the selected organization.')
  if (record.updated_at !== args.expected_updated_at) throw new Error('Complaint changed. Refresh before updating.')
  const start = args.action === 'start'
  const submit = args.action === 'submit'
  if (start ? record.status !== 'Assigned' : record.status !== 'In Progress' || !(submit || args.action === 'progress'))
    throw new Error('This field action is unavailable at the current stage.')
  const remarks = start ? 'Field team started work.' : args.remarks.trim()
  if (!remarks || remarks.length > 1000) throw new Error('Enter details of up to 1000 characters.')
  if (submit && !args.photo) throw new Error('Attach a resolution photo.')
  if (args.photo && (start || args.photo.length > 700000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(args.photo)))
    throw new Error('Invalid evidence photo.')
  const status = submit ? 'Resolution Submitted' : 'In Progress'
  const stamp = new Date(Math.max(Date.now(), Date.parse(record.updated_at) + 1)).toISOString()
  data.complaint_updates.push({ id:crypto.randomUUID(), complaint_id:record.id, updated_by:profile.id,
    previous_status:record.status, new_status:status, remarks, created_at:stamp })
  if (args.photo) data.complaint_evidence.push({ id:crypto.randomUUID(), complaint_id:record.id, uploaded_by:profile.id,
    evidence_type:submit ? 'Resolution' : 'Progress', file_url:args.photo, description:submit ? 'Resolution photo' : 'Work in progress', created_at:stamp })
  record.status = status
  record.updated_at = stamp
  return data
}
