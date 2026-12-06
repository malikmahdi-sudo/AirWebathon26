export const publicAreas = ['Academic buildings','Residential grounds','Commercial campus','Shared outdoor areas']
export const boardKey = 'resolveai.public.v1'
const example = {category:'Electrical', generalized_location:'Academic buildings', priority:'Low', submission_date:'2026-12-01',
  current_status:'Resolved', anonymized_summary:'A teaching-space lighting switch required repair.'}
export function publicSummary(category) {
  const summaries = {
    'Water and Sanitation':'A water and sanitation repair was verified.',
    'Waste Management':'A waste management issue was resolved.',
    Electrical:'An electrical repair was verified.',
    'Roads and Facilities':'A grounds or building repair was verified.'
  }
  return summaries[category] || 'A facility repair was verified.'
}
export function projectLocalBoard(complaints) {
  return complaints.filter(c=>c.is_public).flatMap(c=>{
    if (c.id === '00000000-0000-4000-8003-000000000001') return [{...example,current_status:c.status}]
    if (!publicAreas.includes(c.public_location)) return []
    return [{category:c.category,generalized_location:c.public_location,priority:c.priority,submission_date:c.created_at.slice(0,10),
      current_status:c.status,anonymized_summary:publicSummary(c.category)}]
  }).sort((a,b)=>b.submission_date.localeCompare(a.submission_date))
}
export function readLocalBoard() {
  try {
    const rows = JSON.parse(localStorage.getItem(boardKey))
    if (Array.isArray(rows)) return rows
  } catch { /* Use the public demo fixture when browser storage is unavailable. */ }
  return [example]
}
