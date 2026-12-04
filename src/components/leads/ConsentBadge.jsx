import Badge from '../common/Badge'
import { formatStamp } from '../../services/api/payload'

export function getConsentState(lead) {
  if (lead?.optedOut) {
    return { key: 'opted_out', label: 'Opted out', variant: 'error' }
  }
  if (lead?.tcpaConsentStatus) {
    return { key: 'consent', label: 'Consent', variant: 'ready' }
  }
  return { key: 'no_consent', label: 'No consent', variant: 'error' }
}

export function formatConsentTimestamp(value) {
  if (!value) return ''
  return formatStamp(value) || String(value)
}

export default function ConsentBadge({ lead, showMeta = false, className = '' }) {
  const state = getConsentState(lead)
  const timestamp = formatConsentTimestamp(lead?.consentTimestamp)
  const source = String(lead?.consentSource || '').trim()

  return (
    <div className={className}>
      <Badge variant={state.variant}>{state.label}</Badge>
      {showMeta ? (
        <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-[var(--text-muted)]">
          <p>{timestamp ? `Agreed: ${timestamp}` : 'Agreed: —'}</p>
          <p className="truncate" title={source || undefined}>
            {source ? `Source: ${source}` : 'Source: —'}
          </p>
        </div>
      ) : null}
    </div>
  )
}
