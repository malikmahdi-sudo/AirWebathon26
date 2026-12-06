import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ClipboardPen, FileImage, ScanText, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { aiTriage } from '../../utils/aiTriage'

async function preparePhoto(file) {
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
    throw new Error('Choose a JPEG, PNG or WebP photo up to 8 MB.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.85, 0.65, 0.45]) {
      const url = canvas.toDataURL('image/webp', quality)
      if (url.length <= 680000) return url
    }
    throw new Error('This photo is too detailed to attach. Choose a smaller image.')
  } finally { bitmap.close() }
}

export function SubmitComplaint() {
  const { data, busy, submitComplaint } = useApp()
  const navigate = useNavigate()
  const [fields, setFields] = useState({ title: '', description: '', location: '' })
  const [photo, setPhoto] = useState(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState('')
  const [photoError, setPhotoError] = useState('')
  const [id] = useState(() => crypto.randomUUID())
  const upload = useRef(null)
  const analysis = aiTriage(fields, data.organizations)
  const hasText = Boolean(fields.title.trim() || fields.description.trim())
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
    try {
      await submitComplaint(id, { ...fields, photo })
      navigate('/queue?record=' + id)
    } catch (failure) { setError(failure.message) }
  }
  return <div className="intake-layout">
    <form className="panel intake" onSubmit={submit}>
      <div className="panel-heading"><h2><ClipboardPen size={18}/>Complaint details</h2></div>
      <fieldset disabled={busy} className="intake-fields">
        <label>Title<input name="title" required maxLength={140} value={fields.title} onChange={edit} placeholder="e.g. Water leaking at the library entrance"/></label>
        <label>Description<textarea name="description" required maxLength={4000} value={fields.description} onChange={edit} rows={5} placeholder="Describe the issue and who it affects."/></label>
        <label>Location<input name="location" required maxLength={200} value={fields.location} onChange={edit} placeholder="Building, floor or nearest landmark"/></label>
        <div><label htmlFor="photo">Photo <small>(optional)</small></label>
          <input ref={upload} id="photo" type="file" accept="image/jpeg,image/png,image/webp" disabled={reading} onChange={attach}/>
          <small>JPEG, PNG or WebP · up to 8 MB</small>
          {reading && <small role="status">Preparing preview…</small>}
          {photoError && <small role="alert">{photoError}</small>}
          {photo && <div className="photo-preview"><img src={photo} alt="Complaint attachment preview"/><button type="button" disabled={reading} onClick={() => setPhoto(null)}><Trash2 size={14}/>Remove photo</button></div>}
        </div>
      </fieldset>
      <div className="intake-footer">{error && <p role="alert">{error}</p>}<button className="primary" disabled={busy || reading}>{busy ? 'Submitting…' : 'Submit complaint'}<ArrowRight size={16}/></button></div>
    </form>
    <section className="panel triage-preview" aria-label="AI analysis preview"><div className="panel-heading"><h2><ScanText size={18}/>AI analysis preview</h2></div>
      {hasText ? <div className="details"><dl><dt>Category</dt><dd>{analysis.category}</dd><dt>Subcategory</dt><dd>{analysis.subcategory || 'Manual review'}</dd><dt>Priority</dt><dd className={'priority '+analysis.priority.toLowerCase()}><i/>{analysis.priority}</dd><dt>Summary</dt><dd>{analysis.summary}</dd><dt>Recommended department</dt><dd>{team?.name || 'Manual routing'}</dd></dl><p>{analysis.reason}</p></div> :
        <div className="preview-empty"><FileImage size={22}/><p>Enter a title or description to preview the classification and routing recommendation.</p></div>}
    </section>
  </div>
}
