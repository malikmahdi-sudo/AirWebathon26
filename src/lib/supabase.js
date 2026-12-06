const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env
export const isSupabaseConfigured = import.meta.env.MODE !== 'rehearsal' && Boolean(url && key && URL.canParse(url) && /^https?:/.test(url))
let client

export async function getClient() {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    client ??= createClient(url, key)
  }
  return client
}

export async function rpc(name, args = {}, signal) {
  const client = await getClient()
  const timeout = AbortSignal.timeout(8000)
  const { data, error, status } = await client.rpc(name, args)
    .abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout)
  if (error) throw Object.assign(new Error(error.message), { code: error.code, status })
  return data
}

export function fallbackReason(error) {
  if (error.code === 'PGRST202' || error.code === '42883') return 'Demo schema pending'
  if (!error.status || error.status >= 500) return 'Connection unavailable'
  return null
}

// Opt-in flag for the browser-only sample workspace when Supabase is configured.
export const sampleKey = 'resolveai.sample'
export const sampleChosen = () => { try { return sessionStorage.getItem(sampleKey) === '1' } catch { return false } }
