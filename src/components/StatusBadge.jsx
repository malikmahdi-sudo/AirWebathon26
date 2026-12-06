import { CircleCheck, CircleX, ClipboardCheck, Inbox, MessageSquare, Search, UserCheck, Wrench } from 'lucide-react'
const styles = {
  Submitted: ['neutral', Inbox], 'Under Review': ['neutral', Search], Assigned: ['neutral', UserCheck],
  'In Progress': ['progress', Wrench], 'Resolution Submitted': ['progress', ClipboardCheck],
  Resolved: ['resolved', CircleCheck], Rejected: ['urgent', CircleX], 'Needs More Information': ['urgent', MessageSquare]
}
export function StatusBadge({ status }) {
  const [tone, Icon] = styles[status] || styles.Submitted
  return <span className={'badge ' + tone}><Icon size={14} aria-hidden="true"/>{status}</span>
}
