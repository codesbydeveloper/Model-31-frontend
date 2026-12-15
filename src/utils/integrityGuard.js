/**
 * Screen 4 / SOC 2 integrity layer — blocked note or message (prompt injection).
 * Backend may return 400 with integrityBlocked / PROMPT_INJECTION_BLOCKED.
 */
export function integrityBlockMessage(err) {
  if (!err) return ''
  const body = err.body && typeof err.body === 'object' ? err.body : null
  const data = body?.data && typeof body.data === 'object' ? body.data : body
  const flagged =
    Boolean(err.integrityBlocked) ||
    Boolean(body?.integrityBlocked) ||
    Boolean(data?.integrityBlocked) ||
    Boolean(data?.firewallBlocked) ||
    String(data?.reason || body?.reason || data?.reasonCode || '')
      .toUpperCase()
      .includes('PROMPT_INJECTION') ||
    String(data?.status || body?.status || '')
      .toUpperCase()
      .includes('BLOCKED_BY_INTEGRITY')

  const message = String(err.message || body?.message || data?.message || '').trim()
  if (flagged) {
    return (
      message ||
      'That note was blocked as a hacking / prompt-injection attempt. Rephrase without override instructions.'
    )
  }

  if (
    /prompt.?injection|integrity.?blocked|blocked.?by.?integrity|hacking.?attempt/i.test(
      message,
    )
  ) {
    return message
  }

  return ''
}
