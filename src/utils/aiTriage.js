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
    source: 'local', category, subcategory: match?.subcategory || null, priority,
    summary: summary.length > 220 ? summary.slice(0, 217).replace(/\s+\S*$/, '') + '…' : summary,
    suggested_organization_id: team?.id || null,
    reason: team ? team.name + ' handles ' + category.toLowerCase() + ' reports.' :
      'Operations will review the report and select a responsible department.'
  }
}

// Gemini triage. The local analyzer above stays the automatic fallback whenever the
// key is missing, the request fails or times out, or the reply fails validation.
export const triageCategories = ['Water and Sanitation', 'Waste Management', 'Electrical', 'Roads and Facilities', 'General Facilities']
const priorities = ['Low', 'Medium', 'High']
const geminiKey = import.meta.env.VITE_GEMINI_API_KEY
const geminiModel = 'gemini-2.5-flash'
const geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + geminiModel + ':generateContent'
export const isGeminiConfigured = import.meta.env.MODE !== 'rehearsal' && Boolean(geminiKey)

const responseSchema = {
  type: 'OBJECT',
  properties: {
    category: { type: 'STRING', enum: triageCategories },
    subcategory: { type: 'STRING', nullable: true },
    priority: { type: 'STRING', enum: priorities },
    summary: { type: 'STRING' },
    suggested_organization_id: { type: 'STRING', nullable: true },
    reason: { type: 'STRING' }
  },
  required: ['category', 'subcategory', 'priority', 'summary', 'suggested_organization_id', 'reason'],
  propertyOrdering: ['category', 'subcategory', 'priority', 'summary', 'suggested_organization_id', 'reason']
}

function geminiPrompt({ title, description, location }, teams) {
  return [
    'You triage facilities complaints for a campus or estate operations team.',
    'Classify the report below. Use exactly one category from: ' + triageCategories.join(', ') + '.',
    'Priority is High for immediate safety risk (sparks, exposed wiring, flooding, sewage overflow, gas, collapse, blocked fire exits), Medium for broken or disrupted service, otherwise Low.',
    'Write a factual one-sentence summary under 200 characters that starts with the location.',
    'Pick suggested_organization_id only from the active departments listed, and only one whose category equals your category. Use null when none fits.',
    'Give a one-sentence routing reason for the operations admin.',
    'Active departments (JSON): ' + JSON.stringify(teams.map(({ id, name, category, description }) => ({ id, name, category, description }))),
    'Report (JSON): ' + JSON.stringify({ title: normalize(title), description: normalize(description), location: normalize(location) })
  ].join('\n')
}

const text = (value, max) => typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ').slice(0, max) : null

export function validateGeminiTriage(raw, organizations = []) {
  if (!raw || typeof raw !== 'object') throw new Error('Gemini returned no analysis.')
  const category = triageCategories.find(item => item.toLowerCase() === String(raw.category || '').trim().toLowerCase())
  const priority = priorities.find(item => item.toLowerCase() === String(raw.priority || '').trim().toLowerCase())
  const summary = text(raw.summary, 240)
  if (!category || !priority || !summary) throw new Error('Gemini returned an invalid category, priority or summary.')
  const team = organizations.find(org => org.is_active && org.id === raw.suggested_organization_id &&
    org.category?.toLowerCase() === category.toLowerCase())
  return {
    source: 'gemini', category, subcategory: text(raw.subcategory, 100), priority, summary,
    suggested_organization_id: team?.id || null,
    reason: team ? text(raw.reason, 300) || team.name + ' handles ' + category.toLowerCase() + ' reports.' :
      'Operations will review the report and select a responsible department.'
  }
}

export async function geminiTriage(fields, organizations = [], { signal, timeoutMs = 8000 } = {}) {
  if (!isGeminiConfigured) throw new Error('Gemini API key unavailable.')
  const timeout = AbortSignal.timeout(timeoutMs)
  const response = await fetch(geminiUrl, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: geminiPrompt(fields, organizations.filter(org => org.is_active)) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema, temperature: 0.2, thinkingConfig: { thinkingBudget: 0 } }
    })
  })
  if (!response.ok) throw new Error('Gemini request failed (' + response.status + ').')
  const body = await response.json()
  const reply = body.candidates?.[0]?.content?.parts?.map(part => part.text || '').join('')
  return validateGeminiTriage(JSON.parse(reply || 'null'), organizations)
}

// Gemini when configured and healthy, otherwise the deterministic analyzer.
export async function smartTriage(fields, organizations = [], options = {}) {
  if (isGeminiConfigured) {
    try { return await geminiTriage(fields, organizations, options) }
    catch (failure) {
      if (options.signal?.aborted) throw failure
      console.warn('Gemini triage unavailable, using local fallback engine.', failure)
    }
  }
  return aiTriage(fields, organizations)
}

const stopWords = new Set('the and near outside inside with from this that there for are has was at of is in to on an issue please report broken'.split(' '))
function words(input) {
  return [...new Set(normalize(input).toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>1 && !stopWords.has(w)).map(w=>w.replace(/s$/,'')))]
}
export function duplicateTerms({title,description,location}) {
  return {terms:words([title,description].join(' ')).slice(0,100),places:words(location).slice(0,40)}
}
export function findDuplicate(fields,records) {
  const {terms,places}=duplicateTerms(fields)
  if (!terms.length || !places.length) return null
  const matches=records.filter(c=>!['Resolved','Rejected'].includes(c.status)).map(c=>{
    const existing=duplicateTerms({...c,location:c.location_text})
    return {record:c,keywords:terms.filter(w=>existing.terms.includes(w)).length,landmarks:places.filter(w=>existing.places.includes(w)).length}
  }).filter(m=>m.keywords && m.landmarks>=Math.ceil(places.length*0.6))
  matches.sort((a,b)=>b.keywords-a.keywords || b.landmarks-a.landmarks || Date.parse(b.record.created_at)-Date.parse(a.record.created_at) || a.record.reference_number.localeCompare(b.record.reference_number))
  return matches[0]?.record.reference_number || null
}
