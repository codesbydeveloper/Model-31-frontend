import { apiRequest } from './http'
import { extractList, extractItem, textValue, formatStamp } from './payload'

function boolFlag(value) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return false
  return value === 1 || value === '1' || String(value).toLowerCase() === 'true'
}

function mapConversation(raw) {
  if (!raw || typeof raw !== 'object') return null
  const lead = raw.lead && typeof raw.lead === 'object' ? raw.lead : {}
  return {
    id: raw.leadId || raw.id || raw._id || lead.id,
    leadId: raw.leadId || lead.id || raw.id,
    customerName:
      textValue(raw.customerName) ||
      textValue(lead.customerName) ||
      textValue(lead.name) ||
      'Lead',
    email: textValue(raw.customerEmail || raw.customer_email || raw.email || lead.customerEmail),
    phone: textValue(raw.customerPhone || raw.customer_phone || raw.phone || lead.customerPhone),
    vehicle: textValue(raw.vehicle || lead.vehicle),
    source: textValue(raw.source || lead.source),
    lastMessage: textValue(raw.lastMessage || raw.last_message || raw.preview || raw.message),
    optedOut: boolFlag(raw.optedOut ?? raw.opted_out ?? lead.optedOut ?? lead.opted_out),
    tcpaConsentStatus: boolFlag(
      raw.tcpaConsentStatus ??
        raw.tcpa_consent_status ??
        lead.tcpaConsentStatus ??
        lead.tcpa_consent_status,
    ),
    consentTimestamp: raw.consentTimestamp || raw.consent_timestamp || lead.consentTimestamp || null,
    consentSource: textValue(raw.consentSource || raw.consent_source || lead.consentSource),
  }
}

function mapMessage(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const sender = textValue(raw.senderType || raw.sender || raw.from || 'AI')
  return {
    id: raw.id || raw._id || `msg_${index}`,
    sender,
    senderType: sender,
    text: textValue(raw.message || raw.text || raw.body),
    timestamp: formatStamp(raw.createdAt || raw.timestamp || raw.time),
  }
}

function searchQuery(search) {
  const value = String(search || '').trim()
  if (!value) return ''
  return `?${new URLSearchParams({ search: value }).toString()}`
}

export async function getDealershipConversations(search = '') {
  const payload = await apiRequest(`/api/dealership/conversations${searchQuery(search)}`)
  return extractList(payload, ['conversations', 'leads'])
    .map(mapConversation)
    .filter(Boolean)
}

export async function getDealershipConversation(leadId, search = '') {
  const payload = await apiRequest(
    `/api/dealership/conversations/${encodeURIComponent(leadId)}${searchQuery(search)}`,
  )
  const item = extractItem(payload, ['conversation', 'thread'])
  const messages = Array.isArray(item)
    ? item
    : item?.messages || item?.thread || payload?.messages || []
  return (Array.isArray(messages) ? messages : []).map(mapMessage).filter(Boolean)
}

export async function sendDealershipMessage(leadId, { senderType = 'AI', message }) {
  const payload = await apiRequest(`/api/dealership/conversations/${leadId}/messages`, {
    method: 'POST',
    body: { senderType, message },
  })
  return mapMessage(extractItem(payload, ['message']) || payload) || true
}

const dealershipConversationService = {
  getDealershipConversations,
  getDealershipConversation,
  sendDealershipMessage,
}

export default dealershipConversationService
