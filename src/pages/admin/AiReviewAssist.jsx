import { useEffect, useState } from 'react'
import { Cpu, LoaderCircle, RefreshCw, Sparkles } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { isGeminiConfigured, smartDuplicate, smartTriage } from '../../utils/aiTriage'

// Results are kept per record version so moving between records does not repeat requests.
const cache = new Map()

// Fresh AI recommendation and duplicate check for the admin's triage. Nothing is applied until
// the admin presses "Use AI suggestion" and then confirms or assigns as usual.
export function AiReviewAssist({ record, onApply }) {
  const { data } = useApp()
  const key = record.id + '|' + record.updated_at
  const [state, setState] = useState(() => cache.get(key) || { status: 'loading' })
  const [run, setRun] = useState(0)
  useEffect(() => {
    if (cache.has(key) && !run) { setState(cache.get(key)); return }
    const controller = new AbortController()
    setState({ status: 'loading' })
    const fields = { title: record.title, description: record.description, location: record.location_text }
    Promise.all([
      smartTriage(fields, data.organizations, { signal: controller.signal }),
      smartDuplicate(fields, data.complaints, { signal: controller.signal, excludeId: record.id })
    ]).then(([analysis, duplicate]) => {
      const next = { status: 'done', analysis, duplicate }
      cache.set(key, next)
      if (!controller.signal.aborted) setState(next)
    }).catch(() => { if (!controller.signal.aborted) setState({ status: 'failed' }) })
    return () => controller.abort()
    // Record text and organizations are captured by the record version key.
  }, [key, run]) // eslint-disable-line react-hooks/exhaustive-deps
  const { analysis, duplicate } = state
  const team = analysis && data.organizations.find(o => o.id === analysis.suggested_organization_id)
  const duplicateRecord = duplicate?.reference && data.complaints.find(c => c.reference_number === duplicate.reference)
  const live = analysis?.source === 'gemini'
  return <section className="action-banner ai-assist" aria-label="AI review suggestions">
    <div className="panel-heading"><h3>AI review suggestions</h3>
      {state.status === 'loading' ? <small className="inline-flex items-center gap-1"><LoaderCircle size={12} className="animate-spin"/>{isGeminiConfigured ? 'Asking Gemini…' : 'Analyzing…'}</small> :
        <small className={'inline-flex items-center gap-1 ' + (live ? 'text-accent-teal' : '')}>{live ? <><Sparkles size={12}/>Gemini Live AI</> : <><Cpu size={12}/>Local Fallback Engine</>}</small>}</div>
    {state.status === 'failed' && <p>Suggestions are unavailable. Review the report manually.</p>}
    {state.status === 'done' && <><dl>
      <dt>Category and priority</dt><dd>{analysis.category}{analysis.subcategory ? ' · ' + analysis.subcategory : ''} · {analysis.priority}</dd>
      <dt>Summary</dt><dd>{analysis.summary}</dd>
      <dt>Recommended department</dt><dd>{team?.name || 'Manual routing'}</dd>
      <dt>Reason</dt><dd>{analysis.reason}</dd>
      <dt>Possible duplicate</dt><dd>{duplicate.reference ? <><span className="reference">{duplicate.reference}</span> {duplicateRecord ? '(' + duplicateRecord.status + ') ' : ''}{duplicate.reason}</> : 'No open report matches this one.'}
        {duplicate.source !== analysis.source && <small>{duplicate.source === 'gemini' ? 'Checked by Gemini' : 'Keyword fallback'}</small>}</dd>
    </dl>
    <div className="review-actions"><button type="button" onClick={() => onApply({ category: analysis.category, priority: analysis.priority, summary: analysis.summary,
      organization_id: team?.is_active && team.id !== record.assigned_organization_id ? team.id : '' })}>Use AI suggestion</button>
      <button type="button" onClick={() => { cache.delete(key); setRun(n => n + 1) }}><RefreshCw size={14}/>Re-run</button></div>
    <small>Suggestions fill the form only. Your confirmation or assignment is the decision.</small></>}
  </section>
}
