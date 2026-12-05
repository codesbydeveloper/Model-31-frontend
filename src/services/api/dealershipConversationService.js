import { apiRequest } from './http'
import { extractList, extractItem, textValue, formatStamp } from './payload'

function boolFlag(value) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return false
  return value === 1 || value === '1' || String(value).toLowerCase() === 'true'
}

function channelOf(raw, lead = {}) {
  const value = textValue(
    raw.channel ||
      raw.messageChannel ||
      raw.message_channel ||
      lead.channel ||
      raw.type ||
      raw.threadType,
  ).toLowerCase()
  if (value.includes('sms') || value.includes('text')) return 'sms'
  if (value.includes('email') || value.includes('mail')) return 'email'
  // Infer from contact fields when channel missing
  if (raw.phone || lead.customerPhone || lead.phone) {
    if (!(raw.email || lead.customerEmail || lead.email)) return 'sms'
  }
  return value === 'sms' || value === 'email' ? value : 'email'
}

function mapConversation(raw) {
  if (!raw || typeof raw !== 'object') return null
  const lead = raw.lead && typeof raw.lead === 'object' ? raw.lead : {}
  const sourceCode = textValue(
    raw.sourceCode || raw.source_code || lead.sourceCode || lead.source_code,
  ).toUpperCase()
  const vipOnLot = boolFlag(
    raw.vipOnLot ??
      raw.vip_on_lot ??
      raw.onLot ??
      raw.on_lot ??
      lead.vipOnLot ??
      lead.onLot ??
      lead.on_lot,
  )
  const onLotBadge = textValue(raw.onLotBadge || raw.on_lot_badge || (vipOnLot ? 'VIP ON LOT' : ''))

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
    channel: channelOf(raw, lead),
    copyNote: textValue(
      raw.copyNote || raw.copy_note || raw.summary || raw.noteSummary || raw.note_summary,
    ),
    humanTakeover: boolFlag(
      raw.humanTakeover ?? raw.human_takeover ?? lead.humanTakeover ?? lead.human_takeover,
    ),
    sourceCode,
    locked: boolFlag(raw.locked ?? lead.locked),
    vipOnLot,
    onLotBadge: onLotBadge || (vipOnLot ? 'VIP ON LOT' : ''),
    salespersonName: textValue(
      raw.salespersonName ||
        raw.salesperson_name ||
        raw.salesperson ||
        lead.salespersonName ||
        lead.salesperson,
    ),
    salespersonId:
      raw.salespersonId ||
      raw.salesperson_id ||
      raw.assignedSalespersonId ||
      lead.salespersonId ||
      lead.salesperson?.id ||
      null,
    optedOut: boolFlag(raw.optedOut ?? raw.opted_out ?? lead.optedOut ?? lead.opted_out),
    tcpaConsentStatus: boolFlag(
      raw.tcpaConsentStatus ??
        raw.tcpa_consent_status ??
        lead.tcpaConsentStatus ??
        lead.tcpa_consent_status,
    ),
    consentTimestamp: raw.consentTimestamp || raw.consent_timestamp || lead.consentTimestamp || null,
    consentSource: textValue(raw.consentSource || raw.consent_source || lead.consentSource),
    sold: boolFlag(raw.sold ?? raw.isSold ?? raw.is_sold ?? lead.sold),
  }
}

function mapMessage(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const sender = textValue(raw.senderType || raw.sender || raw.from || 'AI')
  const channel = textValue(raw.channel || raw.messageChannel || raw.message_channel).toLowerCase()
  return {
    id: raw.id || raw._id || `msg_${index}`,
    sender,
    senderType: sender,
    text: textValue(raw.message || raw.text || raw.body),
    timestamp: formatStamp(raw.createdAt || raw.timestamp || raw.time),
    channel: channel.includes('sms') ? 'sms' : channel.includes('email') ? 'email' : '',
  }
}

function searchQuery(search) {
  const value = String(search || '').trim()
  if (!value) return ''
  return `?${new URLSearchParams({ search: value }).toString()}`
}

/** Unified inbox — SMS + Email threads. Prefers /inbox, falls back to /conversations. */
export async function getDealershipConversations(search = '') {
  const query = searchQuery(search)
  let payload
  try {
    payload = await apiRequest(`/api/dealership/inbox${query}`)
  } catch (err) {
    if (err?.status !== 404) throw err
    payload = await apiRequest(`/api/dealership/conversations${query}`)
  }
  return extractList(payload, ['conversations', 'inbox', 'threads', 'leads'])
    .map(mapConversation)
    .filter(Boolean)
}

export async function getDealershipConversation(leadId, search = '') {
  const payload = await apiRequest(
    `/api/dealership/conversations/${encodeURIComponent(leadId)}${searchQuery(search)}`,
  )
  const item = extractItem(payload, ['conversation', 'thread'])
  const record = item && !Array.isArray(item) ? item : payload?.data || payload
  const messages = Array.isArray(item)
    ? item
    : record?.messages || record?.thread || payload?.messages || []
  const thread = mapConversation(record) || mapConversation({ leadId, ...(record || {}) })
  return {
    thread,
    messages: (Array.isArray(messages) ? messages : []).map(mapMessage).filter(Boolean),
  }
}

export async function sendDealershipMessage(leadId, { senderType = 'STAFF', message }) {
  const payload = await apiRequest(`/api/dealership/conversations/${leadId}/messages`, {
    method: 'POST',
    body: { senderType, message },
  })
  return mapMessage(extractItem(payload, ['message']) || payload) || true
}

function mapTakeoverResult(payload, humanTakeover) {
  const item = extractItem(payload, ['conversation', 'thread', 'lead']) || payload?.data || payload
  return {
    humanTakeover: boolFlag(item?.humanTakeover ?? item?.human_takeover ?? humanTakeover),
    message: textValue(payload?.message || payload?.data?.message),
  }
}

/** AI stops replying when humanTakeover is true. Tries all Screen 2 backend aliases. */
export async function setHumanTakeover(leadId, humanTakeover) {
  const id = encodeURIComponent(leadId)
  const body = { humanTakeover: Boolean(humanTakeover) }
  const attempts = [
    { path: `/api/dealership/conversations/${id}/human-takeover`, method: 'PATCH' },
    { path: `/api/dealership/conversations/${id}/human-takeover`, method: 'PUT' },
    { path: `/api/dealership/leads/${id}/human-takeover`, method: 'PATCH' },
  ]

  let lastError
  for (const attempt of attempts) {
    try {
      const payload = await apiRequest(attempt.path, { method: attempt.method, body })
      return mapTakeoverResult(payload, humanTakeover)
    } catch (err) {
      lastError = err
      // Only try the next alias when the route itself is missing
      if (err?.status !== 404) throw err
    }
  }
  throw lastError
}

const dealershipConversationService = {
  getDealershipConversations,
  getDealershipConversation,
  sendDealershipMessage,
  setHumanTakeover,
}

export default dealershipConversationService
