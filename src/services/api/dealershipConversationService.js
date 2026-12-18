import { apiRequest } from './http'
import { extractList, extractItem, textValue, formatStamp } from './payload'

function boolFlag(value) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return false
  return value === 1 || value === '1' || String(value).toLowerCase() === 'true'
}

function channelOf(raw, lead = {}, badges = {}) {
  const value = textValue(
    raw.channelBadge ||
      badges.channel ||
      raw.channel ||
      raw.messageChannel ||
      raw.message_channel ||
      lead.channel ||
      raw.type ||
      raw.threadType,
  ).toLowerCase()
  if (value.includes('voice') || value.includes('call') || value.includes('phone')) return 'voice'
  if (value.includes('sms') || value.includes('text')) return 'sms'
  if (value.includes('email') || value.includes('mail')) return 'email'
  // Infer from contact fields when channel missing
  if (raw.phone || lead.customerPhone || lead.phone) {
    if (!(raw.email || lead.customerEmail || lead.email)) return 'sms'
  }
  if (value === 'sms' || value === 'email' || value === 'voice') return value
  return 'email'
}

function tierOf(raw, lead = {}, badges = {}) {
  const rawTier = textValue(
    raw.buyerTier ||
      raw.buyer_tier ||
      raw.tierBadge ||
      raw.tier_badge ||
      badges.tier ||
      lead.buyerTier ||
      lead.buyer_tier ||
      lead.tier,
  ).toUpperCase()
  if (rawTier.includes('ADVOCATE')) return 'ADVOCATE'
  return 'REGULAR'
}

function appointmentOf(raw, lead = {}) {
  const appointment =
    (raw.appointment && typeof raw.appointment === 'object' ? raw.appointment : null) ||
    (lead.appointment && typeof lead.appointment === 'object' ? lead.appointment : null) ||
    null
  const label = textValue(
    raw.appointmentTime ||
      raw.appointment_time ||
      appointment?.label ||
      appointment?.appointmentTime ||
      appointment?.appointment_time ||
      appointment?.startsAtLabel ||
      lead.appointmentTime ||
      lead.appointment_time,
  )
  const startsAt =
    raw.appointmentStartsAt ||
    raw.appointment_starts_at ||
    appointment?.startsAt ||
    appointment?.starts_at ||
    appointment?.appointmentStartsAt ||
    appointment?.appointment_starts_at ||
    lead.appointmentStartsAt ||
    lead.appointment_starts_at ||
    null
  let formatted = label
  if (!formatted && startsAt) {
    const date = new Date(startsAt)
    if (!Number.isNaN(date.getTime())) {
      formatted = date.toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    }
  }
  if (!formatted && !startsAt) return null
  return {
    label: formatted || '',
    startsAt: startsAt || null,
  }
}

function mapConversation(raw) {
  if (!raw || typeof raw !== 'object') return null
  const lead = raw.lead && typeof raw.lead === 'object' ? raw.lead : {}
  const badges = raw.badges && typeof raw.badges === 'object' ? raw.badges : {}
  const appointment = appointmentOf(raw, lead)
  const sourceCode = textValue(
    raw.sourceCode || raw.source_code || lead.sourceCode || lead.source_code,
  ).toUpperCase()
  const vipOnLot = boolFlag(
    raw.vipOnLot ??
      raw.vip_on_lot ??
      raw.onLot ??
      raw.on_lot ??
      badges.vipOnLot ??
      badges.vip_on_lot ??
      lead.vipOnLot ??
      lead.onLot ??
      lead.on_lot,
  )
  const onLotBadge = textValue(
    raw.onLotBadge ||
      raw.on_lot_badge ||
      badges.onLotBadge ||
      (vipOnLot ? 'VIP ON LOT' : ''),
  )
  const buyerTier = tierOf(raw, lead, badges)
  const tierLabel = textValue(
    raw.tierLabel ||
      raw.tier_label ||
      badges.tierLabel ||
      (buyerTier === 'ADVOCATE' ? '🟣 ADVOCATE' : '🔵 REGULAR'),
  )
  const channel = channelOf(raw, lead, badges)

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
    channel,
    channelBadge: textValue(raw.channelBadge || badges.channel) || channel,
    buyerTier,
    tierBadge: buyerTier,
    tierLabel: tierLabel || (buyerTier === 'ADVOCATE' ? '🟣 ADVOCATE' : '🔵 REGULAR'),
    copyNote: textValue(
      raw.copyNote || raw.copy_note || raw.summary || raw.noteSummary || raw.note_summary,
    ),
    humanTakeover: boolFlag(
      raw.humanTakeover ?? raw.human_takeover ?? lead.humanTakeover ?? lead.human_takeover,
    ),
    // Step 8 — CLAIM / collision guard pause window
    humanUntil:
      raw.humanUntil ||
      raw.human_until ||
      raw.humanTakeoverUntil ||
      raw.human_takeover_until ||
      lead.humanUntil ||
      lead.human_until ||
      null,
    humanUntilLabel: textValue(
      raw.humanUntilLabel ||
        raw.human_until_label ||
        raw.humanTakeoverUntilLabel ||
        lead.humanUntilLabel ||
        lead.human_until_label,
    ),
    // STEP 7 — AI-buyer redirect turn badge
    ...(() => {
      const aiRedirectStage =
        raw.aiRedirectStage ??
        raw.ai_redirect_stage ??
        lead.aiRedirectStage ??
        lead.ai_redirect_stage ??
        null
      const aiRedirectTurn =
        raw.aiRedirectTurn ??
        raw.ai_redirect_turn ??
        lead.aiRedirectTurn ??
        lead.ai_redirect_turn ??
        aiRedirectStage ??
        null
      const turnNum = Number(aiRedirectTurn)
      const explicitBadge = textValue(
        raw.aiRedirectBadge ||
          raw.ai_redirect_badge ||
          lead.aiRedirectBadge ||
          lead.ai_redirect_badge,
      )
      const aiRedirectBadge =
        explicitBadge ||
        (turnNum >= 1 && turnNum <= 3 ? `AI redirect: Turn ${turnNum}` : '')
      return {
        aiRedirectStage,
        aiRedirectTurn,
        aiRedirectBadge,
        aiRedirectScript:
          raw.aiRedirectScript ??
          raw.ai_redirect_script ??
          lead.aiRedirectScript ??
          lead.ai_redirect_script ??
          null,
      }
    })(),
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
    optedOut: boolFlag(
      raw.optedOut ?? raw.opted_out ?? lead.optedOut ?? lead.opted_out,
    ),
    tcpaConsentStatus: boolFlag(
      raw.tcpaConsentStatus ??
        raw.tcpa_consent_status ??
        lead.tcpaConsentStatus ??
        lead.tcpa_consent_status,
    ),
    consentTimestamp: raw.consentTimestamp || raw.consent_timestamp || lead.consentTimestamp || null,
    consentSource: textValue(raw.consentSource || raw.consent_source || lead.consentSource),
    sold: boolFlag(raw.sold ?? raw.isSold ?? raw.is_sold ?? lead.sold),
    // Step 6 — appointment reminder / no-show
    appointment,
    appointmentTime: appointment?.label || '',
    channels: Array.isArray(raw.channels)
      ? raw.channels.map((item) => textValue(item).toLowerCase()).filter(Boolean)
      : channel
        ? [channel]
        : [],
    voiceCallId: textValue(raw.voiceCallId || raw.voice_call_id || lead.voiceCallId),
    voiceRecordingUrl: textValue(
      raw.voiceRecordingUrl || raw.voice_recording_url || raw.recordingUrl || lead.voiceRecordingUrl,
    ),
    voiceTranscript: textValue(
      raw.voiceTranscript || raw.voice_transcript || raw.transcript || lead.voiceTranscript,
    ),
    voiceSummary: textValue(raw.voiceSummary || raw.voice_summary || lead.voiceSummary),
    voiceDuration:
      raw.voiceDuration ?? raw.voice_duration ?? lead.voiceDuration ?? lead.voice_duration ?? null,
    voiceLeadId: textValue(raw.voiceLeadId || raw.voice_lead_id || lead.voiceLeadId),
    voiceTransferredTo: textValue(
      raw.voiceTransferredTo ||
        raw.voice_transferred_to ||
        raw.transferredTo ||
        raw.transferred_to ||
        lead.voiceTransferredTo,
    ),
    voiceMissed: boolFlag(
      raw.voiceMissed ?? raw.voice_missed ?? raw.missed ?? lead.voiceMissed ?? lead.voice_missed,
    ),
  }
}

function mapMessage(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const sender = textValue(raw.senderType || raw.sender || raw.from || 'AI')
  const channel = textValue(raw.channel || raw.messageChannel || raw.message_channel).toLowerCase()
  let normalized = ''
  if (channel.includes('voice') || channel.includes('call')) normalized = 'voice'
  else if (channel.includes('sms') || channel.includes('text')) normalized = 'sms'
  else if (channel.includes('email') || channel.includes('mail')) normalized = 'email'
  return {
    id: raw.id || raw._id || `msg_${index}`,
    sender,
    senderType: sender,
    text: textValue(raw.message || raw.text || raw.body),
    timestamp: formatStamp(raw.createdAt || raw.timestamp || raw.time),
    channel: normalized,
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
  const id = encodeURIComponent(leadId)
  const query = searchQuery(search)
  let payload
  try {
    payload = await apiRequest(`/api/dealership/inbox/${id}${query}`)
  } catch (err) {
    if (err?.status !== 404) throw err
    payload = await apiRequest(`/api/dealership/conversations/${id}${query}`)
  }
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

function mapBuyerTierResult(payload, fallbackTier = 'REGULAR') {
  const item =
    extractItem(payload, ['lead', 'conversation', 'thread', 'data']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)
  const badges = item?.badges && typeof item.badges === 'object' ? item.badges : {}
  const hasExplicitTier = Boolean(
    textValue(
      item?.buyerTier ||
        item?.buyer_tier ||
        item?.tierBadge ||
        item?.tier_badge ||
        badges.tier ||
        badges.tierLabel,
    ),
  )
  const buyerTier = hasExplicitTier ? tierOf(item || {}, {}, badges) : fallbackTier
  const tierLabel = textValue(
    item?.tierLabel ||
      item?.tier_label ||
      badges.tierLabel ||
      (buyerTier === 'ADVOCATE' ? '🟣 ADVOCATE' : '🔵 REGULAR'),
  )
  return {
    buyerTier,
    tierBadge: textValue(item?.tierBadge || item?.tier_badge || badges.tier) || buyerTier,
    tierLabel: tierLabel || (buyerTier === 'ADVOCATE' ? '🟣 ADVOCATE' : '🔵 REGULAR'),
    message: textValue(payload?.message || item?.message),
  }
}

/**
 * Step 13 — manager only. Salesperson gets 403.
 * PATCH leads|conversations|inbox .../buyer-tier
 */
export async function setBuyerTier(leadId, buyerTier) {
  const id = encodeURIComponent(leadId)
  const nextTier = String(buyerTier || 'REGULAR').toUpperCase().includes('ADVOCATE')
    ? 'ADVOCATE'
    : 'REGULAR'
  const body = { buyerTier: nextTier }
  const attempts = [
    `/api/dealership/leads/${id}/buyer-tier`,
    `/api/dealership/conversations/${id}/buyer-tier`,
    `/api/dealership/inbox/${id}/buyer-tier`,
  ]

  let lastError
  for (const path of attempts) {
    try {
      const payload = await apiRequest(path, { method: 'PATCH', body })
      return mapBuyerTierResult(payload, nextTier)
    } catch (err) {
      lastError = err
      if (err?.status === 403) throw err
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
  setBuyerTier,
}

export default dealershipConversationService
