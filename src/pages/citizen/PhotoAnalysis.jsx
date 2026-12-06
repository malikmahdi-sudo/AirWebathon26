import { useState } from 'react'

export function PhotoAnalysis({photo,apply}) {
  const [state,setState]=useState('idle')
  const [hint,setHint]=useState(null)
  async function analyze(){
    setState('reading')
    try {
      const {recognizePhoto}=await import('../../utils/photoRecognition')
      const result=await recognizePhoto(photo)
      setHint(result);setState(result?'matched':'uncertain')
    }catch{ setState('error') }
  }
  return <div className="photo-analysis">
    {(state==='idle' || state==='reading' || state==='error') && <button type="button" disabled={state==='reading'} onClick={analyze}>{state==='reading'?'Analyzing on this device…':state==='error'?'Retry photo analysis':'Identify facility in photo'}</button>}
    <small role="status">{state==='uncertain'?'No confident facility match. Describe the issue in your own words.':state==='error'?'Photo analysis is unavailable. You can still send the report.':state==='matched'?'Possible object: '+hint.label+' · '+hint.service:state==='applied'?'Photo observation added to the description.':''}</small>
    {state==='matched' && <button type="button" onClick={()=>{apply('Possible '+hint.service+' issue pictured ('+hint.label+').');setState('applied')}}>Add observation to description</button>}
  </div>
}
