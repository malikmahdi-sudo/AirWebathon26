import { useState } from 'react'
import { ClipboardCheck, Play } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { preparePhoto } from '../../utils/preparePhoto'

export function FieldWork({ record }) {
  const { fieldUpdate, busy } = useApp()
  const [action, setAction] = useState('progress')
  const [remarks, setRemarks] = useState('')
  const [photo, setPhoto] = useState(null)
  const [reading, setReading] = useState(false)
  const [feedback, setFeedback] = useState('')
  const submit = action === 'submit'
  async function save(next) {
    setFeedback('')
    try {
      await fieldUpdate(record, next, remarks, photo)
      setRemarks(''); setPhoto(null)
      setFeedback(next === 'submit' ? 'Resolution sent to Operations for verification.' : next === 'start' ? 'Work started.' : 'Progress saved.')
    } catch (error) { setFeedback(error.message) }
  }
  async function attach(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    setReading(true); setFeedback(''); setPhoto(null)
    try { setPhoto(await preparePhoto(file)) }
    catch (error) { setFeedback(error.message) }
    finally { setReading(false) }
  }
  return <section className="field-work">
    {record.status === 'Assigned' && <button className="primary" disabled={busy} onClick={()=>save('start')}><Play size={15}/>Start work</button>}
    {record.status === 'In Progress' && <form className="admin-fields" onSubmit={e=>{e.preventDefault();save(action)}}>
      <h3><ClipboardCheck size={16}/>Field update</h3>
      <label>Update type<select disabled={busy || reading} value={action} onChange={e=>setAction(e.target.value)}><option value="progress">Progress update</option><option value="submit">Resolution submission</option></select></label>
      <label>{submit ? 'Resolution details' : 'Progress remarks'}<textarea required maxLength={1000} rows={3} disabled={busy} value={remarks} onChange={e=>setRemarks(e.target.value)}/></label>
      <label>{submit ? 'Resolution photo (required)' : 'Progress photo (optional)'}<input type="file" disabled={busy || reading} accept="image/jpeg,image/webp,image/png" onChange={attach}/></label>
      {reading && <small role="status">Preparing photo…</small>}
      {photo && <div className="photo-preview"><img alt="Field evidence preview" src={photo}/><button type="button" disabled={busy} onClick={()=>setPhoto(null)}>Remove photo</button></div>}
      <button className="primary" disabled={busy || reading || !remarks.trim() || (submit && !photo)}>{submit ? 'Submit resolution' : 'Save progress'}</button>
    </form>}
    {feedback && <p role="status">{feedback}</p>}
  </section>
}
