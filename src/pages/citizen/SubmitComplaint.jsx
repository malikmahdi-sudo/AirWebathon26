import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ClipboardPen, Cpu, FileImage, LoaderCircle, ScanText, Sparkles, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { aiTriage, geminiTriage, isGeminiConfigured } from '../../utils/aiTriage'

import { PhotoAnalysis } from './PhotoAnalysis'
import { preparePhoto } from '../../utils/preparePhoto'

export function SubmitComplaint() {
  const { data, busy, submitComplaint, checkDuplicate } = useApp()
  const navigate = useNavigate()
  const [fields, setFields] = useState({ title: '', description: '', location: '', latitude:'', longitude:'' })
  const [duplicate,setDuplicate]=useState(null)
  useEffect(()=>{
    const controller=new AbortController()
    setDuplicate(null)
    if (!fields.location.trim() || !(fields.title.trim() || fields.description.trim())) return
    const timer=setTimeout(async()=>{
      try { const match=await checkDuplicate(fields,controller.signal);if(!controller.signal.aborted) setDuplicate(match?.reference ? match : null) }
      catch { /* Duplicate hints are optional and never block intake. */ }
    },isGeminiConfigured ? 1200 : 300)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[fields,checkDuplicate])
  const [photo, setPhoto] = useState(null)
  const [reading, setReading] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [id] = useState(() => crypto.randomUUID())
  const upload = useRef(null)
  const hasText = Boolean(fields.title.trim() || fields.description.trim())
  // Gemini refines the instant local preview after typing pauses. Any failure or timeout
  // leaves the deterministic local result in place.
  const draftKey = JSON.stringify([fields.title.trim(), fields.description.trim(), fields.location.trim()])
  const [remote, setRemote] = useState({ key: null, result: null, status: 'idle' })
  useEffect(() => {
    if (!isGeminiConfigured || !hasText) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setRemote({ key: draftKey, result: null, status: 'checking' })
      try {
        const result = await geminiTriage(fields, data.organizations, { signal: controller.signal })
        if (!controller.signal.aborted) setRemote({ key: draftKey, result, status: 'done' })
      } catch (failure) {
        if (!controller.signal.aborted) {
          console.warn('Gemini triage unavailable, using local fallback engine.', failure)
          setRemote({ key: draftKey, result: null, status: 'failed' })
        }
      }
    }, 900)
    return () => { clearTimeout(timer); controller.abort() }
  }, [draftKey, hasText, data.organizations])
  const current = remote.key === draftKey ? remote : { status: isGeminiConfigured && hasText ? 'checking' : 'idle' }
  const analysis = current.result || aiTriage(fields, data.organizations)
  const live = analysis.source === 'gemini'
  const team = data.organizations.find(org => org.id === analysis.suggested_organization_id)
  function edit(event) { setFields({ ...fields, [event.target.name]: event.target.value }) }
  async function attach(event) {
    const file = event.target.files[0]
    if (!file) return
    setReading(true)
    setPhotoError('')
    try { setPhoto(await preparePhoto(file)) }
    catch (failure) { setPhotoError(failure.message || 'The photo could not be opened.') }
    finally { setReading(false); if (upload.current) upload.current.value = '' }
  }
  async function submit(event) {
    event.preventDefault()
    setError('')
    setSending(true)
    try {
      // While Gemini is still answering, submitComplaint asks it again with a short timeout.
      await submitComplaint(id, { ...fields, photo, analysis: current.status === 'checking' ? null : analysis })
      navigate('/queue?record=' + id)
    } catch (failure) { setError(failure.message) }
    finally { setSending(false) }
  }
  return <div className="intake-layout">
    <form className="panel intake" onSubmit={submit}>
      <div className="panel-heading"><h2><ClipboardPen size={18}/>Complaint details</h2></div>
      <fieldset disabled={busy || sending} className="intake-fields">
        <label>Title<input name="title" required maxLength={140} value={fields.title} onChange={edit} placeholder="e.g. Water leaking at the library entrance"/></label>
        <label>Description<textarea name="description" required maxLength={4000} value={fields.description} onChange={edit} rows={5} placeholder="Describe the issue and who it affects."/></label>
        <label>Location<input name="location" required maxLength={200} value={fields.location} onChange={edit} placeholder="Building, floor or nearest landmark"/></label>
        <details className="coordinate-inputs"><summary>Add coordinates (optional)</summary><div className="coordinate-pair">
          <label>Latitude<input type="number" name="latitude" step="any" min="-90" max="90" required={Boolean(fields.longitude)} value={fields.latitude} onChange={edit}/></label>
          <label>Longitude<input type="number" name="longitude" step="any" min="-180" max="180" required={Boolean(fields.latitude)} value={fields.longitude} onChange={edit}/></label>
        </div></details>
        {duplicate && <aside role="status" className="action-banner"><strong>Potential Duplicate Detected</strong><p>{duplicate.reason} Reference <span className="reference">{duplicate.reference}</span>. You can still submit your report.</p>
          <small className="inline-flex items-center gap-1">{duplicate.source === 'gemini' ? <><Sparkles size={12}/>Checked by Gemini</> : <><Cpu size={12}/>Keyword match</>}</small></aside>}
        <div><label htmlFor="photo">Photo <small>(optional)</small></label>
          <input ref={upload} id="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={reading} onChange={attach}/>
          <small>JPEG, PNG or WebP · up to 8 MB</small>
          {reading && <small role="status">Preparing preview…</small>}
          {photoError && <small role="alert">{photoError}</small>}
          {photo && <div className="photo-preview"><img src={photo} alt="Complaint attachment preview"/><button type="button" disabled={reading} onClick={() => setPhoto(null)}><Trash2 size={14}/>Remove photo</button></div>}
          {photo && <PhotoAnalysis key={photo} photo={photo} apply={note=>setFields(current=>({...current,description:[current.description,note].filter(Boolean).join(' ').slice(0,4000)}))}/>}
        </div>
      </fieldset>
      <div className="intake-footer">{error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || reading || sending}>{busy || sending ? 'Submitting…' : 'Submit complaint'}<ArrowRight size={16}/></button></div>
    </form>
    <section className="panel triage-preview" aria-label="AI analysis preview"><div className="panel-heading"><h2><ScanText size={18}/>AI analysis preview</h2>
      {hasText && <span role="status" className={'inline-flex shrink-0 items-center gap-1.5 rounded-md border border-line bg-subtle px-2 py-0.5 text-xs font-semibold ' + (live ? 'text-accent-teal' : 'text-muted')}>
        {current.status === 'checking' ? <><LoaderCircle size={13} className="animate-spin"/>Asking Gemini…</> :
          live ? <><Sparkles size={13}/>Gemini Live AI</> : <><Cpu size={13}/>Local Fallback Engine</>}</span>}</div>
      {hasText ? <div className="details"><dl><dt>Category</dt><dd>{analysis.category}</dd><dt>Subcategory</dt><dd>{analysis.subcategory || 'Manual review'}</dd><dt>Priority</dt><dd className={'priority '+analysis.priority.toLowerCase()}><i/>{analysis.priority}</dd><dt>Summary</dt><dd>{analysis.summary}</dd><dt>Recommended department</dt><dd>{team?.name || 'Manual routing'}</dd></dl><p>{analysis.reason}</p></div> :
        <div className="preview-empty"><FileImage size={22}/><p>Enter a title or description to preview the classification and routing recommendation.</p></div>}
    </section>
  </div>
}
