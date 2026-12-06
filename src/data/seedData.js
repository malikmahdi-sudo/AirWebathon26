import seed from './demo.json'
import { approvedEvidence } from '../utils/citizenIntake'

export const demoProfiles = seed.profiles
export const defaultProfileId = demoProfiles.find(profile => profile.role === 'admin').id
export const createDemoData = () => structuredClone(seed)

export function scopeData(data, profile) {
  const complaints = data.complaints.filter(record =>
    profile.role === 'admin' ||
    (profile.role === 'citizen' && record.citizen_id === profile.id) ||
    (profile.role === 'organization' && record.assigned_organization_id === profile.organization_id)
  )
  const ids = new Set(complaints.map(record => record.id))
  return {
    ...data, complaints,
    complaint_updates: data.complaint_updates.filter(row => ids.has(row.complaint_id)),
    complaint_evidence: data.complaint_evidence.filter(row => ids.has(row.complaint_id) &&
      (profile.role !== 'citizen' || row.evidence_type !== 'Resolution' ||
       complaints.some(c => c.id === row.complaint_id && approvedEvidence(row, c, data.complaint_updates, data.profiles))))
  }
}
