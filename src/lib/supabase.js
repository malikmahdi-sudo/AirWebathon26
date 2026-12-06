const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env
export const isSupabaseConfigured = import.meta.env.MODE !== 'rehearsal' && Boolean(url && key && URL.canParse(url) && /^https?:/.test(url))
let client

export async function demoRpc(name, args = {}, signal) {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    client ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } })
  }
  const timeout = AbortSignal.timeout(8000)
  const { data, error, status } = await client.rpc('resolveai_demo_' + name, args)
    .abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout)
  if (error) throw Object.assign(new Error(error.message), { code: error.code, status })
  return data
}

export function fallbackReason(error) {
  if (error.code === 'PGRST202' || error.code === '42883') return 'Demo schema pending'
  if (!error.status || error.status >= 500) return 'Connection unavailable'
  return null
}
