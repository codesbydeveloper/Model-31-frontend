import Badge from '../common/Badge'

export function billboardSourceLabel(lead) {
  const code = String(lead?.sourceCode || '').trim().toUpperCase()
  if (!code) return ''
  const name = String(lead?.salesperson || '').trim()
  const isPool = code === 'DEALER' || !lead?.salespersonId || name === 'Unassigned'
  if (isPool || code === 'DEALER') {
    return `Billboard: ${code}`
  }
  return `Billboard: ${code}${name ? ` (${name})` : ''}`
}

export default function BillboardSourceBadge({ lead, className = '' }) {
  const label = billboardSourceLabel(lead)
  if (!label) {
    const fallback = String(lead?.source || '').trim()
    return fallback ? <Badge variant="neutral" className={className}>{fallback}</Badge> : '—'
  }
  const locked = Boolean(lead?.locked)
  return (
    <div className={className}>
      <Badge variant={locked ? 'ready' : 'pending'}>{label}</Badge>
      {locked ? (
        <p className="mt-1 text-[11px] text-[var(--text-muted)]">Locked</p>
      ) : null}
    </div>
  )
}
