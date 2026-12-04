const REASON_LABELS = {
  OPTED_OUT: 'Customer opted out',
  QUIET_HOURS: 'Outside 8 AM–9 PM',
  NO_CONSENT: 'No consent',
  A2P_NOT_REGISTERED: 'A2P number not registered',
}

function reasonFromText(text) {
  const upper = String(text || '').toUpperCase()
  return (
    Object.keys(REASON_LABELS).find((code) => upper.includes(code)) || ''
  )
}

export function tcpaReasonLabel(reason) {
  const code = String(reason || '').toUpperCase()
  return REASON_LABELS[code] || ''
}

/** Friendly message when the TCPA guard blocks/holds a send (403). */
export function tcpaBlockMessage(err) {
  const body = err?.body
  const code =
    body?.reason ||
    body?.code ||
    body?.errorCode ||
    body?.data?.reason ||
    reasonFromText(body?.message || err?.message)

  const label = tcpaReasonLabel(code)
  if (label) return label

  const message = String(err?.message || body?.message || '')
  if (/texting\s+(blocked|held)/i.test(message)) {
    return message.replace(/^Texting\s+(blocked|held):\s*/i, '').trim() || message
  }
  return ''
}
