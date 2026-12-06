import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'

function TextRecord({ path }) {
  const [text, setText] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch(path, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error()
      return response.text()
    }).then(value => { if (!controller.signal.aborted) setText(value.slice(0, 6000)) })
      .catch(() => { if (!controller.signal.aborted) setText('Preview unavailable.') })
    return () => controller.abort()
  }, [path])
  return <pre className="evidence-text">{text || 'Loading inspection record…'}</pre>
}

export function EvidencePreview({ file, approved }) {
  const url = file.file_url || ''
  const [open, setOpen] = useState(false)
  const image = /^data:image\/(jpeg|png|webp);base64,/i.test(url) || /\.(jpeg|jpg|png|webp)(?:\?|$)/i.test(url) && /^(https:\/\/|\/(?!\/))/.test(url)
  const text = /^\/evidence\/[\w-]+\.txt$/.test(url)
  return <div className="evidence-item"><small>{approved ? 'Approved resolution evidence' : file.evidence_type + ' evidence'}</small>
    {image ? <figure><img src={url} alt={file.description || 'Complaint evidence'} loading="lazy"/><figcaption>{file.description}</figcaption></figure> :
      text ? <><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><FileText size={15}/>{file.description || 'Inspection record'}</button>{open && <TextRecord path={url}/>}</> :
      /^https:\/\//i.test(url) ? <a href={url} target="_blank" rel="noreferrer">{file.description || 'Open evidence'}</a> : <p>Preview unavailable.</p>}
  </div>
}
