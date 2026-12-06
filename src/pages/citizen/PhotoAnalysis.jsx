import { useState } from 'react'
import { Cpu, Sparkles } from 'lucide-react'
import { isGeminiConfigured } from '../../utils/gemini'

export function PhotoAnalysis({photo,apply}) {
  const [state,setState]=useState('idle')
  const [hint,setHint]=useState(null)
  async function analyze(){
    setState('reading')
    try {
      const {recognizeIssuePhoto}=await import('../../utils/photoInsight')
      const result=await recognizeIssuePhoto(photo)
      setHint(result);setState(result.match?'matched':'uncertain')
    }catch{ setState('error') }
  }
  const match=hint?.match
  const Badge=hint?.source==='gemini'?Sparkles:Cpu
  return <div className="photo-analysis">
    {(state==='idle' || state==='reading' || state==='error') && <button type="button" disabled={state==='reading'} onClick={analyze}>
      {state==='reading'?(isGeminiConfigured?'Analyzing with Gemini…':'Analyzing on this device…'):state==='error'?'Retry photo analysis':'Identify issue in photo'}</button>}
    {hint && state!=='reading' && <small className={hint.source==='gemini'?'inline-flex items-center gap-1 text-accent-teal':'inline-flex items-center gap-1'}><Badge size={12}/>{hint.source==='gemini'?'Gemini vision':'On-device fallback model'}</small>}
    <small role="status">{state==='uncertain'?'No confident facility issue found. Describe the issue in your own words.':state==='error'?'Photo analysis is unavailable. You can still send the report.':
      state==='matched'?(match.hazard?'Possible safety hazard · ':'')+match.label+' · '+match.service+(hint.source==='gemini'?'. '+match.observation:''):state==='applied'?'Photo observation added to the description.':''}</small>
    {state==='matched' && <button type="button" onClick={()=>{apply('Photo: '+match.observation);setState('applied')}}>Add observation to description</button>}
  </div>
}
