import seed from '../data/demo.json'

export const publicAreas = ['Academic buildings','Residential grounds','Commercial campus','Shared outdoor areas']
export const boardKey = 'resolveai.public.v2'
// Statuses an admin can publish from: the report has been reviewed and is not closed as invalid.
export const publishableStatuses = ['Under Review','Assigned','In Progress','Resolution Submitted','Resolved']

// A neutral starting point the admin reviews before publishing. It never quotes report text.
export function suggestPublicSummary(record, zone) {
  const topic = (record.subcategory || record.category || 'facility').toLowerCase()
  const area = (zone || 'a campus area').toLowerCase()
  const stage = record.status === 'Resolved' ? 'was repaired and verified' :
    ['In Progress','Resolution Submitted'].includes(record.status) ? 'is being repaired' :
    record.status === 'Assigned' ? 'has been assigned to a service team' : 'is under review'
  return 'A ' + topic + ' issue in ' + area + ' ' + stage + '.'
}

// Mirrors resolveai_workspace.unsafe_public_summary in migration 006.
export function publicSummaryProblem(record, summary, reporter) {
  const text = summary.trim()
  if (text.length < 10 || text.length > 200) return 'Write a public summary of 10 to 200 characters.'
  if (/[a-z0-9._%+-]+@[a-z0-9-]+\.[a-z0-9.-]+/i.test(text) || /https?:\/\/|www\./i.test(text)) return 'Remove email addresses and links from the public summary.'
  if (/[0-9][0-9 ()+.-]{5,}[0-9]/.test(text)) return 'Remove phone numbers and long reference numbers from the public summary.'
  const words = new Set(text.toLowerCase().split(/[^a-z0-9]+/))
  if ((reporter?.full_name || '').toLowerCase().split(/[^a-z0-9]+/).some(n => n.length >= 3 && words.has(n))) return "Remove the reporter's name from the public summary."
  const place = record.location_text.trim().toLowerCase()
  if (place.length >= 4 && text.toLowerCase().includes(place)) return 'Use a generalized area instead of the exact reported location.'
  if (record.title.length >= 12 && text.toLowerCase().includes(record.title.trim().toLowerCase())) return "Rewrite the summary instead of copying the reporter's title."
  return null
}

// Local twin of publish_issue / unpublish_issue. `publication` null removes the entry.
export function applyPublication(data, actor, recordId, publication) {
  const item = data.complaints.find(c => c.id === recordId)
  if (actor.role !== 'admin' || !item) throw new Error('Operations admin required.')
  const note = (remarks) => data.complaint_updates.push({ id:crypto.randomUUID(), complaint_id:item.id, updated_by:actor.id,
    previous_status:item.status, new_status:item.status, remarks, created_at:new Date().toISOString() })
  if (!publication) {
    if (item.is_public) { item.is_public = false; note('Removed from the community board.') }
    return data
  }
  if (!publishableStatuses.includes(item.status)) throw new Error('Review the complaint before publishing it.')
  if (!publicAreas.includes(publication.zone)) throw new Error('Select a general public area.')
  const problem = publicSummaryProblem(item, publication.summary, data.profiles.find(p => p.id === item.citizen_id))
  if (problem) throw new Error(problem)
  const wasPublic = item.is_public
  Object.assign(item, { is_public:true, public_location:publication.zone, public_summary:publication.summary.trim() })
  note(wasPublic ? 'Public board entry updated.' : 'Anonymized summary published to the community board.')
  return data
}

// Same six fields and filter as public.resolveai_community_issues().
export function projectLocalBoard(complaints) {
  return complaints.filter(c => c.is_public && c.status !== 'Rejected' && publicAreas.includes(c.public_location) && c.public_summary?.trim())
    .map(c => ({ category:c.category, generalized_location:c.public_location, priority:c.priority, submission_date:c.created_at.slice(0,10),
      current_status:c.status, anonymized_summary:c.public_summary }))
    .sort((a,b) => b.submission_date.localeCompare(a.submission_date))
}
export function readLocalBoard(accounts=false) {
  try {
    const rows = JSON.parse(localStorage.getItem(accounts ? boardKey+'.accounts' : boardKey))
    if (Array.isArray(rows)) return rows
  } catch { /* Use the sample fixture when browser storage is unavailable. */ }
  return accounts ? [] : projectLocalBoard(seed.complaints)
}
