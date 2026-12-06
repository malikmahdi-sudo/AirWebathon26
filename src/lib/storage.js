import { getClient, isSupabaseConfigured } from './supabase'

// Evidence photos live in the private `complaint-evidence` bucket. The database stores
// a stable reference (storage://complaint-evidence/<path>) and the browser asks for a
// short-lived signed URL when it displays the photo. Without Storage, the prepared
// data URL is saved instead, exactly as before.
export const evidenceBucket = 'complaint-evidence'
const refPrefix = 'storage://' + evidenceBucket + '/'
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const refPattern = new RegExp('^' + refPrefix + '(demo/' + uuid + '|account/' + uuid + '/' + uuid + ')/' + uuid + '\\.(jpeg|png|webp)$')
const dataUrlPattern = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/

export const isStorageRef = value => typeof value === 'string' && refPattern.test(value)
export const isDataPhoto = value => typeof value === 'string' && value.length <= 700000 && dataUrlPattern.test(value)
export const isEvidencePhoto = value => isStorageRef(value) || isDataPhoto(value)

function withTimeout(promise, ms, message) {
  let timer
  return Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms) })])
    .finally(() => clearTimeout(timer))
}

// Upload a prepared data URL. Returns the storage reference, or the original data URL
// when Storage is not configured, the bucket is missing or the upload fails.
export async function uploadEvidence(photo, { scope, ownerId, recordId }) {
  if (!isSupabaseConfigured || !isDataPhoto(photo)) return photo
  try {
    const type = photo.slice(5, photo.indexOf(';'))
    const folder = scope === 'account' ? 'account/' + ownerId + '/' + recordId : 'demo/' + recordId
    const path = folder + '/' + crypto.randomUUID() + '.' + type.split('/')[1]
    const blob = await (await fetch(photo)).blob()
    const client = await getClient()
    const { error } = await withTimeout(client.storage.from(evidenceBucket).upload(path, blob, { contentType: type, upsert: false }),
      15000, 'Evidence upload timed out.')
    if (error) throw error
    const ref = refPrefix + path
    if (!isStorageRef(ref)) throw new Error('Unexpected evidence path.')
    return ref
  } catch (failure) {
    console.warn('Supabase Storage unavailable, saving the photo inline.', failure)
    return photo
  }
}

const signed = new Map()
// Resolve a stored evidence value to something an <img> can load.
export async function evidenceUrl(value) {
  if (!isStorageRef(value)) return value
  const cached = signed.get(value)
  if (cached && cached.expires > Date.now()) return cached.url
  const client = await getClient()
  const { data, error } = await client.storage.from(evidenceBucket).createSignedUrl(value.slice(refPrefix.length), 3600)
  if (error || !data?.signedUrl) throw error || new Error('Signed URL unavailable.')
  signed.set(value, { url: data.signedUrl, expires: Date.now() + 50 * 60 * 1000 })
  return data.signedUrl
}
