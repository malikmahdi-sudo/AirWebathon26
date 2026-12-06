// The same synchronous classifier powers the preview and the saved recommendation.
const services = [
  ['Water and Sanitation', 'Pipeline Leakage', /\b(pipe(?:line)?s?|leak(?:ing|age|s)?|burst|plumbing|tap|faucet|hydrant)\b/gi],
  ['Water and Sanitation', 'Drainage', /\b(drains?|drainage|sewer|sewage|flood(?:ing|ed)?|toilets?)\b/gi],
  ['Water and Sanitation', 'Water Supply', /\b(water supply|no water|water pressure|drinking water)\b/gi],
  ['Waste Management', 'Waste Collection', /\b(bins?|garbage|trash|waste|litter|collection|dumpster|rubbish)\b/gi],
  ['Waste Management', 'Recycling', /\b(recycl(?:e|ing|ables)|compost)\b/gi],
  ['Electrical', 'Power Distribution', /\b(electric(?:ity|al)?|outage|power|wir(?:e|es|ing)|switch(?:es)?|spark(?:s|ing)?|socket|breaker|transformer)\b/gi],
  ['Electrical', 'Campus Lighting', /\b(light(?:s|ing)?|streetlights?|lamps?|bulbs?)\b/gi],
  ['Roads and Facilities', 'Road and Path Repair', /\b(roads?|potholes?|pav(?:ing|ement)|slabs?|sidewalks?|curbs?|asphalt)\b/gi],
  ['Roads and Facilities', 'Building Maintenance', /\b(doors?|hinges?|windows?|ceilings?|walls?|benches|bench|railings?|stairs?|gates?)\b/gi]
]

const immediateRisk = /\b(sparks?|sparking|smoke|on fire|exposed (?:live )?wir(?:e|es|ing)|electric shock|sewage overflow|flood(?:ing|ed)|burst|collapsed|gas leak|blocked fire exit|campus.wide outage|no (?:power|water) (?:across|throughout))\b/i
const disruption = /\b(broken|blocked|out of order|fail(?:ed|ure)|outage|overflow(?:ing)?|leak(?:ing|age)?|potholes?|intermittent|obstruct(?:ed|ing)|no water|not working|lights? (?:are )?out)\b/i
const normalize = value => String(value || '').trim().replace(/\s+/g, ' ')

export function aiTriage({ title, description, location } = {}, organizations = []) {
  const subject = normalize(title)
  const detail = normalize(description)
  const place = normalize(location)
  const scores = services.map(([category, subcategory, pattern]) => ({
    category, subcategory,
    score: (subject.match(pattern)?.length || 0) * 3 + (detail.match(pattern)?.length || 0)
  })).sort((a, b) => b.score - a.score)
  const match = scores[0].score ? scores[0] : null
  const category = match?.category || 'General Facilities'
  const team = match && organizations.find(org => org.is_active && org.category?.toLowerCase() === category.toLowerCase())
  const report = (subject + '. ' + detail).replace(/\b(?:no|without) (?:signs? of )?(?:sparks?|smoke|flooding|gas leak)\b/gi, '')
  const priority = immediateRisk.test(report) ? 'High' : disruption.test(report) ? 'Medium' : 'Low'
  const sentences = detail.match(/[^.!?]+[.!?]?/g)?.map(text => text.trim()).filter(Boolean) || []
  const observation = sentences.find(sentence => immediateRisk.test(sentence)) || sentences[0] || subject
  const summary = [place, observation].filter(Boolean).join(' — ')
  return {
    category, subcategory: match?.subcategory || null, priority,
    summary: summary.length > 220 ? summary.slice(0, 217).replace(/\s+\S*$/, '') + '…' : summary,
    suggested_organization_id: team?.id || null,
    reason: team ? team.name + ' handles ' + category.toLowerCase() + ' reports.' :
      'Operations will review the report and select a responsible department.'
  }
}
