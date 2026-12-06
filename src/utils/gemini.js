// Shared Gemini client. Every AI feature calls askGemini and keeps its own rule-based
// fallback, so a missing key, a timeout, a quota error or an invalid reply never blocks work.
const geminiKey = import.meta.env.VITE_GEMINI_API_KEY
export const geminiModel = import.meta.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite'
const geminiUrl = 'https://generativelanguage.googleapis.com/v1beta/models/' + geminiModel + ':generateContent'
export const isGeminiConfigured = import.meta.env.MODE !== 'rehearsal' && Boolean(geminiKey)

// Gemini 3 models take a thinking level; 2.5 models take a token budget.
const thinkingConfig = /^gemini-2\./.test(geminiModel) ? { thinkingBudget: 0 } : { thinkingLevel: 'minimal' }

export const normalize = value => String(value || '').trim().replace(/\s+/g, ' ')
export const cleanText = (value, max) => typeof value === 'string' && value.trim() ? value.trim().replace(/\s+/g, ' ').slice(0, max) : null

// A data URL (from preparePhoto) as an inline image part.
export function imagePart(dataUrl) {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(dataUrl || '')
  if (!match) throw new Error('Gemini can only read JPEG, PNG or WebP photos.')
  return { inlineData: { mimeType: match[1], data: match[2] } }
}

export async function askGemini(parts, responseSchema, { signal, timeoutMs = 8000, temperature = 0.2 } = {}) {
  if (!isGeminiConfigured) throw new Error('Gemini API key unavailable.')
  const timeout = AbortSignal.timeout(timeoutMs)
  const response = await fetch(geminiUrl, {
    method: 'POST',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: parts.map(part => typeof part === 'string' ? { text: part } : part) }],
      generationConfig: { responseMimeType: 'application/json', responseSchema, temperature, thinkingConfig }
    })
  })
  if (!response.ok) {
    const detail = await response.json().catch(() => null)
    throw new Error('Gemini request failed (' + response.status + ')' + (detail?.error?.message ? ': ' + detail.error.message : '.'))
  }
  const body = await response.json()
  if (body.promptFeedback?.blockReason) throw new Error('Gemini declined the request (' + body.promptFeedback.blockReason + ').')
  const reply = body.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || '').join('')
  if (!reply) throw new Error('Gemini returned an empty reply.')
  return JSON.parse(reply)
}

// Runs the Gemini path and falls back to the rule path on any failure except a caller abort.
export async function withFallback(label, gemini, rules, signal) {
  if (isGeminiConfigured) {
    try { return await gemini() }
    catch (failure) {
      if (signal?.aborted) throw failure
      console.warn('Gemini ' + label + ' unavailable, using the rule-based fallback.', failure)
    }
  }
  return rules()
}
