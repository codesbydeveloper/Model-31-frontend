import { API_BASE_URL } from '../../config/api'
import { withLoading } from '../../context/loadingStore'
import { apiRequest, ApiError, getAuthToken } from './http'
import { extractList, extractItem, textValue, formatStamp } from './payload'

function boolFlag(value) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return false
  return value === 1 || value === '1' || String(value).toLowerCase() === 'true'
}

function webhookHealthOf(raw) {
  const label = textValue(raw.webhookLabel || raw.webhook_label || raw.webhookStatus || raw.webhook_status)
  const health = textValue(raw.webhookHealth || raw.webhook_health || label).toLowerCase()
  if (
    health === 'green' ||
    health === 'ok' ||
    health === 'healthy' ||
    health === 'up' ||
    health.includes('green')
  ) {
    return { health: 'green', label: label || 'Healthy', ok: true }
  }
  if (
    health === 'red' ||
    health === 'down' ||
    health === 'error' ||
    health === 'unhealthy' ||
    health.includes('red')
  ) {
    return { health: 'red', label: label || 'Down', ok: false }
  }
  // Fallback: explicit boolean / connected flags
  if (boolFlag(raw.webhookOk ?? raw.webhook_ok ?? raw.webhookConnected ?? raw.webhook_connected)) {
    return { health: 'green', label: label || 'Healthy', ok: true }
  }
  return { health: 'red', label: label || 'Down', ok: false }
}

/**
 * Step 16 — connected / pending / failed (A2P yellow pending).
 */
function connectionStatusOf(raw) {
  const statusRaw = textValue(
    raw.connectionStatus ||
      raw.connection_status ||
      raw.carrierStatus ||
      raw.carrier_status ||
      raw.status,
  ).toLowerCase()
  const colorRaw = textValue(
    raw.connectionColor || raw.connection_color || raw.statusColor || raw.status_color,
  ).toLowerCase()
  const badgeRaw = textValue(raw.connectionBadge || raw.connection_badge)
  const a2pStatus = textValue(raw.a2pStatus || raw.a2p_status || raw.twilioA2pStatus).toLowerCase()
  const pendingA2pFlag = boolFlag(
    raw.pendingA2p ?? raw.pending_a2p ?? raw.a2pPending ?? raw.a2p_pending,
  )
  const statusReason = textValue(
    raw.statusReason ||
      raw.status_reason ||
      raw.connectionReason ||
      raw.connection_reason ||
      raw.reason,
  )

  let status = ''
  if (
    statusRaw === 'connected' ||
    statusRaw === 'live' ||
    statusRaw === 'ok' ||
    statusRaw === 'healthy' ||
    colorRaw === 'green' ||
    badgeRaw.includes('🟩')
  ) {
    status = 'connected'
  } else if (
    statusRaw === 'pending' ||
    statusRaw === 'waiting' ||
    colorRaw === 'yellow' ||
    colorRaw === 'amber' ||
    badgeRaw.includes('🟨') ||
    pendingA2pFlag ||
    a2pStatus === 'pending'
  ) {
    status = 'pending'
  } else if (
    statusRaw === 'failed' ||
    statusRaw === 'error' ||
    statusRaw === 'disconnected' ||
    colorRaw === 'red' ||
    badgeRaw.includes('🟥')
  ) {
    status = 'failed'
  } else {
    // Legacy webhook health fallback when connection fields are absent
    const webhook = webhookHealthOf(raw)
    status = webhook.ok ? 'connected' : 'failed'
  }

  const badge =
    badgeRaw ||
    (status === 'connected' ? '🟩' : status === 'pending' ? '🟨' : '🟥')
  const color =
    colorRaw ||
    (status === 'connected' ? 'green' : status === 'pending' ? 'yellow' : 'red')
  const label =
    status === 'connected'
      ? 'Connected'
      : status === 'pending'
        ? statusReason || 'Pending'
        : statusReason || 'Failed'

  return {
    connectionStatus: status,
    connectionBadge: badge,
    connectionColor: color,
    a2pStatus,
    pendingA2p: status === 'pending' || pendingA2pFlag,
    statusReason:
      statusReason ||
      (status === 'pending' ? 'Waiting for A2P approval' : ''),
    label,
  }
}

function normalizePath(value) {
  const text = textValue(value)
  if (!text) return ''
  if (text.startsWith('http')) {
    try {
      return new URL(text).pathname
    } catch {
      return text
    }
  }
  return text.startsWith('/') ? text : `/${text}`
}

function formatSoldDate(value) {
  const text = textValue(value)
  if (!text) return '—'
  const date = new Date(text.length === 10 ? `${text}T00:00:00` : text)
  if (Number.isNaN(date.getTime())) return text
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

function formatFeeUsd(value) {
  const amount = Number(value ?? 31)
  const safe = Number.isFinite(amount) ? amount : 31
  return `$${safe.toFixed(2)}`
}

function sourceBadgeOf(raw = {}) {
  const badge = textValue(raw.sourceBadge || raw.source_badge || raw.sourceLabel || raw.source_label)
  if (badge) return badge
  const source = textValue(
    raw.attributionSource || raw.attribution_source || raw.source || raw.attribution_method,
  ).toUpperCase()
  if (source.includes('SWAP')) return 'Swap attributed'
  if (source.includes('AUTO') || source.includes('VIN_DROP') || source.includes('VANISH')) {
    return 'Auto VIN drop'
  }
  if (source.includes('CSV') || source.includes('SOLD_CSV')) return 'Sold CSV'
  if (source.includes('SMS') || source.includes('TEXT')) return 'SMS SOLD'
  if (source.includes('MARK') || source.includes('BUTTON') || source.includes('MANUAL')) {
    return 'Mark Sold'
  }
  return textValue(raw.attributionSource || raw.attribution_source || raw.source) || 'Mark Sold'
}

function paymentStatusOf(raw = {}) {
  const value = textValue(
    raw.paymentStatus || raw.payment_status || raw.billingStatus || raw.billing_status,
  )
    .toLowerCase()
    .replace(/\s+/g, '_')
  if (!value) return ''
  if (value.includes('paid')) return 'paid'
  if (value.includes('invoice')) return 'invoiced'
  if (value.includes('disputed') || value === 'dispute') return 'disputed'
  if (value.includes('void')) return 'disputed_void'
  if (value.includes('pending')) return 'pending_review'
  return value
}

function paymentStatusLabel(status) {
  const value = String(status || '').toLowerCase()
  if (!value) return '—'
  if (value === 'paid') return 'Paid'
  if (value === 'invoiced') return 'Invoiced'
  if (value === 'disputed') return 'Disputed'
  if (value === 'disputed_void') return 'Void'
  if (value === 'pending_review') return 'Pending review'
  return textValue(status) || '—'
}

function visitTypeLabel(raw = {}) {
  const value = textValue(
    raw.verifiedVisitType ||
      raw.verified_visit_type ||
      raw.visitType ||
      raw.visit_type ||
      raw.visitLabel ||
      raw.visit_label,
  ).toUpperCase()
  if (!value) return ''
  if (value.includes('HERE') || value.includes('SMS_HERE_CHECKIN')) return 'HERE'
  if (value.includes('APPOINT') || value.includes('APPT')) return 'Appt'
  if (value.includes('CLAIM') || value.includes('STAFF')) return 'CLAIM'
  if (value.includes('POST_VISIT_SMS')) return 'SMS'
  return textValue(
    raw.verifiedVisitType || raw.verified_visit_type || raw.visitType || raw.visit_type,
  )
}

function buyerConfirmedOf(raw = {}) {
  const value =
    raw.buyerConfirmedPurchase ??
    raw.buyer_confirmed_purchase ??
    raw.buyerConfirmed ??
    raw.buyer_confirmed
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return null
  const text = String(value).toLowerCase()
  if (text === '1' || text === 'true' || text === 'yes') return true
  if (text === '0' || text === 'false' || text === 'no') return false
  return null
}

const ATTRIBUTION_TIER_LABELS = {
  TIER_1_EXACT_VIN: 'Tier 1 Exact VIN',
  TIER_1: 'Tier 1 Exact VIN',
  TIER_2_SHOWROOM_VISIT_SWAP: 'Tier 2 Visit swap',
  TIER_2: 'Tier 2 Visit swap',
  TIER_3_SHOWROOM_VISIT_MATCH: 'Tier 3 Visit match',
  TIER_3: 'Tier 3 Visit match',
}

function attributionTierCode(raw = {}) {
  const view = raw.viewProof && typeof raw.viewProof === 'object' ? raw.viewProof : null
  return textValue(
    raw.attributionTier ||
      raw.attribution_tier ||
      raw.tier ||
      view?.attributionTier ||
      view?.attribution_tier ||
      view?.tier,
  ).toUpperCase()
}

function attributionTierLabel(raw = {}) {
  const view = raw.viewProof && typeof raw.viewProof === 'object' ? raw.viewProof : null
  const explicit = textValue(
    raw.attributionTierLabel ||
      raw.attribution_tier_label ||
      raw.tierLabel ||
      raw.tier_label ||
      view?.attributionTierLabel ||
      view?.attribution_tier_label ||
      view?.tierLabel,
  )
  if (explicit) return explicit
  const code = attributionTierCode(raw)
  if (!code) return ''
  if (ATTRIBUTION_TIER_LABELS[code]) return ATTRIBUTION_TIER_LABELS[code]
  if (code.includes('TIER_1') || code.includes('EXACT_VIN')) return 'Tier 1 Exact VIN'
  if (code.includes('TIER_2') || code.includes('SWAP')) return 'Tier 2 Visit swap'
  if (code.includes('TIER_3') || code.includes('VISIT_MATCH')) return 'Tier 3 Visit match'
  return ''
}

function mapProof(raw) {
  if (!raw || typeof raw !== 'object') return null
  const proof =
    (raw.proof && typeof raw.proof === 'object' ? raw.proof : null) ||
    (raw.proofJson && typeof raw.proofJson === 'object' ? raw.proofJson : null) ||
    (raw.proof_json && typeof raw.proof_json === 'object' ? raw.proof_json : null) ||
    raw
  return {
    vin: textValue(proof.vin || raw.vin) || '—',
    vehicle: textValue(
      proof.vehicle ||
        proof.vehicleTitle ||
        raw.vehicleTitle ||
        raw.vehicle_title ||
        raw.vehicle,
    ) || '—',
    dealershipId: String(
      proof.dealer_id || proof.dealershipId || raw.dealershipId || raw.dealership_id || '',
    ),
    dealershipName: textValue(
      proof.dealershipName || raw.dealershipName || raw.dealership_name || raw.dealerName,
    ),
    sourceBadge: sourceBadgeOf({ ...raw, ...proof }),
    paymentStatus: paymentStatusOf(raw),
    paymentStatusLabel: paymentStatusLabel(paymentStatusOf(raw)),
    fingerprint: textValue(
      proof.sha256_fingerprint ||
        proof.sha256Fingerprint ||
        proof.fingerprint ||
        raw.sha256Fingerprint ||
        raw.sha256_fingerprint ||
        raw.fingerprint,
    ),
    vanishedAt: formatSoldDate(
      proof.vanished_from_inventory_at ||
        proof.vanishedAt ||
        proof.vanished_at ||
        raw.vanishedAt ||
        raw.vanished_at,
    ),
    firstAiTouchAt: formatSoldDate(
      proof.first_ai_touch_at || proof.firstAiTouchAt || raw.firstAiTouchAt,
    ),
    lastAiTouchAt: formatSoldDate(
      proof.last_ai_touch_at || proof.lastAiTouchAt || raw.lastAiTouchAt,
    ),
    billedAt: formatSoldDate(proof.billed_at || proof.billedAt || raw.billedAt || raw.billed_at),
    attributionMethod: textValue(
      proof.attribution_method ||
        proof.attributionMethod ||
        raw.attributionSource ||
        raw.attribution_source,
    ),
    attributionTier: attributionTierCode({ ...raw, ...proof }),
    attributionTierLabel: attributionTierLabel({ ...raw, ...proof }),
    transcriptFingerprint: textValue(
      proof.transcript_sha256 || proof.transcriptSha256 || proof.transcript_fingerprint,
    ),
    visitType: visitTypeLabel({ ...raw, ...proof }),
    buyerConfirmed: buyerConfirmedOf({ ...raw, ...proof }),
    feeUsd: formatFeeUsd(proof.fee_usd ?? proof.feeUsd ?? raw.feeUsd ?? 31),
    raw: proof,
  }
}

function mapSoldCar(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const vin = textValue(raw.vin) || '—'
  const vehicleTitle = textValue(
    raw.vehicleTitle || raw.vehicle_title || raw.vehicle || raw.title || raw.car,
  )
  const sourceBadge = sourceBadgeOf(raw)
  const paymentStatus = paymentStatusOf(raw)
  const fingerprint = textValue(
    raw.sha256Fingerprint || raw.sha256_fingerprint || raw.fingerprint,
  )
  const inlineProof = mapProof(raw)
  const tierLabel =
    attributionTierLabel(raw) || inlineProof?.attributionTierLabel || ''
  return {
    id: String(raw.id || raw._id || `${vin}_${index}`),
    soldDate: formatSoldDate(
      raw.soldAt || raw.sold_at || raw.soldDate || raw.sold_date || raw.createdAt,
    ),
    buyerName: textValue(raw.buyerName || raw.buyer_name || raw.customerName || raw.name) || '—',
    buyerPhone: textValue(raw.buyerPhone || raw.buyer_phone || raw.phone) || '—',
    vin,
    vehicleTitle: vehicleTitle || '—',
    source: sourceBadge,
    sourceBadge,
    paymentStatus,
    paymentStatusLabel: paymentStatusLabel(paymentStatus),
    fingerprint,
    visitType: visitTypeLabel(raw),
    buyerConfirmed: buyerConfirmedOf(raw),
    attributionTier: attributionTierCode(raw) || inlineProof?.attributionTier || '',
    attributionTierLabel: tierLabel,
    proofUrl: textValue(raw.proofUrl || raw.proof_url || raw.adminProofUrl),
    proof: inlineProof,
    hasProof: Boolean(
      fingerprint ||
        inlineProof?.fingerprint ||
        raw.proof ||
        raw.proofJson ||
        raw.proof_json ||
        textValue(raw.proofUrl || raw.proof_url || raw.adminProofUrl),
    ),
    feeUsd: formatFeeUsd(raw.feeUsd ?? raw.fee_usd ?? raw.fee ?? raw.amount ?? 31),
  }
}

function mapPendingReview(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const vin = textValue(raw.vin) || '—'
  const dealershipId = String(
    raw.dealershipId || raw.dealership_id || raw.dealerId || raw.dealer_id || '',
  )
  const paymentStatus = paymentStatusOf(raw)
  const disputed = Boolean(
    raw.disputed ||
      raw.isDisputed ||
      raw.is_disputed ||
      paymentStatus === 'disputed' ||
      String(raw.statusLabel || raw.status || '').toLowerCase().includes('disputed'),
  )
  return {
    id: String(raw.id || raw._id || `${dealershipId}_${vin}_${index}`),
    dealershipId,
    dealershipName:
      textValue(raw.dealershipName || raw.dealership_name || raw.dealerName || raw.dealer) ||
      dealershipId ||
      '—',
    vin,
    vehicleTitle: textValue(
      raw.vehicleTitle || raw.vehicle_title || raw.vehicle || raw.title,
    ) || '—',
    vanishedAt: formatSoldDate(raw.vanishedAt || raw.vanished_at || raw.createdAt),
    reason: textValue(raw.reason || raw.matchReason || raw.match_reason || raw.statusReason) ||
      'Model-only match — needs review',
    sourceBadge: sourceBadgeOf(raw) || 'Pending review',
    paymentStatus,
    paymentStatusLabel: disputed
      ? 'Disputed'
      : paymentStatusLabel(paymentStatus),
    disputed,
    disputedLabel: disputed
      ? textValue(raw.disputedLabel || raw.disputed_label) || 'Disputed'
      : '',
    visitType: visitTypeLabel(raw),
    buyerConfirmed: buyerConfirmedOf(raw),
  }
}

function mapRooftop(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const id = String(raw.id || raw.dealershipId || raw.dealership_id || `rooftop_${index}`)
  const carsSold = Number(raw.carsSold ?? raw.cars_sold ?? raw.soldCount ?? raw.sold ?? 0) || 0
  const amountOwed = Number(
    raw.amountOwed ?? raw.amount_owed ?? raw.owed ?? raw.totalOwed ?? carsSold * 31,
  )
  const webhook = webhookHealthOf(raw)
  const connection = connectionStatusOf(raw)
  const soldCarsUrl =
    normalizePath(raw.soldCarsUrl || raw.sold_cars_url || raw.soldCarsPath) ||
    `/api/super-admin/billing/rooftops/${encodeURIComponent(id)}/sold-cars`
  const securityAlertsUrl = normalizePath(
    raw.securityAlertsUrl ||
      raw.security_alerts_url ||
      raw.alertsUrl ||
      raw.alerts_url,
  )
  return {
    id,
    name: textValue(raw.name || raw.dealershipName || raw.dealership_name || raw.dealership) || 'Dealership',
    carsSold,
    amountOwed: Number.isFinite(amountOwed) ? amountOwed : carsSold * 31,
    soldCarsUrl,
    securityAlertsUrl,
    connectionStatus: connection.connectionStatus,
    connectionBadge: connection.connectionBadge,
    connectionColor: connection.connectionColor,
    a2pStatus: connection.a2pStatus,
    pendingA2p: connection.pendingA2p,
    statusReason: connection.statusReason,
    connectionLabel: connection.label,
    webhookHealth: webhook.health,
    webhookLabel: webhook.label,
    webhookOk: webhook.ok,
  }
}

export async function getBillingRooftops() {
  const payload = await apiRequest('/api/super-admin/billing/rooftops')
  return extractList(payload, ['rooftops', 'dealerships', 'dealers', 'items'])
    .map(mapRooftop)
    .filter(Boolean)
}

export async function getBillingRooftop(dealershipId) {
  const payload = await apiRequest(
    `/api/super-admin/billing/rooftops/${encodeURIComponent(dealershipId)}`,
  )
  const item = extractItem(payload, ['rooftop', 'dealership', 'dealer']) || payload?.data || payload
  return mapRooftop(item)
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

/**
 * Step 5 — VIN list for one rooftop.
 * GET /api/super-admin/billing/rooftops/:dealershipId/sold-cars
 */
export async function getRooftopSoldCars(dealershipId, soldCarsUrl = '') {
  const path =
    normalizePath(soldCarsUrl) ||
    `/api/super-admin/billing/rooftops/${encodeURIComponent(dealershipId)}/sold-cars`
  const payload = await apiRequest(path)
  const source =
    extractItem(payload, ['soldCars', 'verifiedSold', 'data', 'log']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)
  const items = extractList(source, ['items', 'rows', 'sales', 'sold', 'cars', 'log'])
    .map(mapSoldCar)
    .filter(Boolean)
  const total = Number(source?.total ?? payload?.total ?? items.length) || items.length
  const totalFeeRaw = Number(source?.totalFee ?? source?.total_fee ?? payload?.totalFee)
  return {
    items,
    total,
    totalFee: Number.isFinite(totalFeeRaw)
      ? formatFeeUsd(totalFeeRaw)
      : formatFeeUsd(total * 31),
  }
}

/**
 * STEP E — Super Admin proof for a billed VIN.
 * Tries path aliases; falls back to list-row proof fields.
 */
export async function getSoldCarProof(dealershipId, vin, rowFallback = null) {
  const cleanVin = String(vin || '').trim()
  const dealer = String(dealershipId || '').trim()
  if (!cleanVin || cleanVin === '—' || !dealer) {
    if (rowFallback?.proof || rowFallback?.fingerprint) {
      return mapProof(rowFallback.proof?.raw || rowFallback) || rowFallback.proof
    }
    throw new ApiError('Missing dealership or VIN for proof lookup.', 400)
  }

  const encodedVin = encodeURIComponent(cleanVin)
  const encodedDealer = encodeURIComponent(dealer)
  const attempts = [
    `/api/super-admin/billing/rooftops/${encodedDealer}/sold-cars/${encodedVin}/proof`,
    `/api/super-admin/billing/rooftops/${encodedDealer}/sold-cars/proof?vin=${encodedVin}`,
  ]

  let lastError
  for (const path of attempts) {
    try {
      const payload = await apiRequest(path)
      const item =
        extractItem(payload, ['proof', 'data', 'item', 'sold']) ||
        (payload?.data && typeof payload.data === 'object' ? payload.data : payload)
      const mapped = mapProof(item) || mapProof(payload)
      if (mapped?.fingerprint || mapped?.vin) return mapped
    } catch (err) {
      lastError = err
      if (err?.status && err.status !== 404) throw err
    }
  }

  if (rowFallback?.proof || rowFallback?.fingerprint) {
    return mapProof(rowFallback.proof?.raw || rowFallback) || rowFallback.proof
  }

  throw lastError || new ApiError('Proof not found for this VIN.', 404)
}

/**
 * STEP E — model-only matches waiting for Approve / Void.
 * GET /api/super-admin/billing/pending-review
 */
export async function getPendingReview() {
  const payload = await apiRequest('/api/super-admin/billing/pending-review')
  const source =
    extractItem(payload, ['pendingReview', 'pending', 'data']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)
  const items = extractList(source, ['items', 'rows', 'pending', 'pendingReview', 'queue'])
    .map(mapPendingReview)
    .filter(Boolean)
  return {
    items,
    total: Number(source?.total ?? payload?.total ?? items.length) || items.length,
  }
}

/**
 * POST /api/super-admin/billing/pending-review/approve
 */
export async function approvePendingReview({ dealershipId, vin }) {
  const payload = await apiRequest('/api/super-admin/billing/pending-review/approve', {
    method: 'POST',
    body: { dealershipId, vin },
  })
  return {
    message: textValue(payload?.message || payload?.data?.message) || 'Approved — $31 billed.',
    fingerprint: textValue(
      payload?.sha256Fingerprint ||
        payload?.fingerprint ||
        payload?.data?.sha256Fingerprint ||
        payload?.data?.fingerprint,
    ),
  }
}

/**
 * POST /api/super-admin/billing/pending-review/void
 */
export async function voidPendingReview({ dealershipId, vin, reason = 'manual_void' }) {
  const payload = await apiRequest('/api/super-admin/billing/pending-review/void', {
    method: 'POST',
    body: { dealershipId, vin, reason },
  })
  return {
    message: textValue(payload?.message || payload?.data?.message) || 'Voided (append-only).',
  }
}

/**
 * GET /api/super-admin/billing/export
 * Optional ?dealershipId= — SUMMARY rows + each CAR.
 */
export async function exportBillingCsv(dealershipId = '') {
  const token = getAuthToken()
  const params = new URLSearchParams()
  const id = String(dealershipId || '').trim()
  if (id) params.set('dealershipId', id)
  const query = params.toString()
  const path = `/api/super-admin/billing/export${query ? `?${query}` : ''}`

  return withLoading(async () => {
    let response
    try {
      response = await fetch(`${API_BASE_URL}${path}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: 'include',
      })
    } catch {
      throw new ApiError(
        `Cannot reach the server. Make sure the API is running at ${API_BASE_URL}.`,
      )
    }

    if (!response.ok) {
      const body = await response.json().catch(() => null)
      throw new ApiError(
        body?.message || body?.error || `Request failed (${response.status})`,
        response.status,
        body,
      )
    }

    const disposition = response.headers.get('content-disposition') || ''
    const match = String(disposition).match(/filename="?([^"]+)"?/i)
    downloadBlob(await response.blob(), match?.[1] || 'billing.csv')
  })
}

function alertTypeOf(raw = {}) {
  const value = textValue(
    raw.type || raw.alertType || raw.alert_type || raw.kind || raw.category || raw.code,
  ).toUpperCase()
  if (value.includes('INSIDER') || value.includes('MANIPULATION')) {
    return 'INSIDER_MANIPULATION'
  }
  if (value.includes('PQC') || value.includes('QUARANTINE')) {
    return 'PQC_QUARANTINE'
  }
  // Heuristic from message / reason when type is missing
  const blob = textValue(
    `${raw.message || ''} ${raw.reason || ''} ${raw.title || ''} ${raw.summary || ''}`,
  ).toUpperCase()
  if (
    blob.includes('INSIDER') ||
    blob.includes('MANIPULATION') ||
    blob.includes('UNAUTHORIZED DISCOUNT')
  ) {
    return 'INSIDER_MANIPULATION'
  }
  return 'PQC_QUARANTINE'
}

function alertTypeLabel(type) {
  if (type === 'INSIDER_MANIPULATION') return 'Insider manipulation'
  return 'PQC quarantine'
}

function reasonTextOf(value) {
  if (value == null || value === '') return ''
  if (typeof value === 'string' || typeof value === 'number') {
    const text = String(value).trim()
    if (!text || text.includes('[object Object]')) return ''
    return text
  }
  if (typeof value !== 'object') return ''
  // Prefer human fields; never String(object) → "[object Object]"
  return textValue(
    value.label ||
      value.message ||
      value.reason ||
      value.detail ||
      value.description ||
      value.code ||
      value.name ||
      value.title,
  )
}

function securityAlertReason(raw, type) {
  const reasons = Array.isArray(raw?.reasons)
    ? raw.reasons.map((item) => reasonTextOf(item)).filter(Boolean)
    : []
  if (reasons.length) return reasons.join(', ')

  const candidates = [
    raw?.detail,
    raw?.details,
    raw?.reason,
    raw?.message,
    raw?.summary,
    raw?.description,
    raw?.note,
    raw?.title,
  ]
  for (const candidate of candidates) {
    const text = reasonTextOf(candidate)
    if (text) return text
  }

  return type === 'INSIDER_MANIPULATION'
    ? 'Suspicious price / unauthorized discount'
    : 'Bad or held CSV row'
}

function mapSecurityAlert(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const type = alertTypeOf(raw)
  const dealershipName = textValue(
    raw.dealershipName ||
      raw.dealership_name ||
      raw.dealerName ||
      raw.dealer_name ||
      raw.rooftopName ||
      raw.rooftop ||
      raw.dealership ||
      raw.dealer,
  )
  const vin = textValue(raw.vin || raw.vehicleVin || raw.vehicle_vin)
  const vehicle = textValue(
    raw.vehicleTitle || raw.vehicle_title || raw.vehicle || raw.stockNumber || raw.stock_number,
  )
  return {
    id: String(raw.id || raw._id || raw.alertId || `${type}_${index}`),
    type,
    typeLabel: alertTypeLabel(type),
    dealershipId: String(
      raw.dealershipId || raw.dealership_id || raw.dealerId || raw.rooftopId || '',
    ),
    dealershipName: dealershipName || '—',
    vin: vin || '—',
    vehicle: vehicle || '—',
    reason: securityAlertReason(raw, type),
    createdAt: formatStamp(
      raw.createdAt || raw.created_at || raw.timestamp || raw.detectedAt || raw.detected_at,
    ),
  }
}

/**
 * Step 15 — PQC quarantine + insider manipulation alerts.
 * GET /api/super-admin/billing/security-alerts
 * GET /api/super-admin/billing/alerts
 */
export async function getSecurityAlerts(securityAlertsUrl = '') {
  const attempts = [
    normalizePath(securityAlertsUrl),
    '/api/super-admin/billing/security-alerts',
    '/api/super-admin/billing/alerts',
  ].filter(Boolean)

  let lastError
  let payload
  for (const path of [...new Set(attempts)]) {
    try {
      payload = await apiRequest(path)
      lastError = null
      break
    } catch (err) {
      lastError = err
      if (err?.status !== 404) throw err
    }
  }
  if (lastError) throw lastError

  const source =
    extractItem(payload, ['alerts', 'securityAlerts', 'data', 'feed']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)

  const quarantineRaw = extractList(source, [
    'quarantineAlerts',
    'quarantine_alerts',
    'pqcAlerts',
    'pqc_alerts',
    'quarantine',
  ])
  const insiderRaw = extractList(source, [
    'insiderAlerts',
    'insider_alerts',
    'manipulationAlerts',
    'manipulation_alerts',
    'insider',
  ])
  const combinedRaw = extractList(source, [
    'alerts',
    'securityAlerts',
    'security_alerts',
    'items',
    'rows',
    'feed',
  ])

  const mappedCombined = combinedRaw.map(mapSecurityAlert).filter(Boolean)
  const quarantineAlerts = (
    quarantineRaw.length
      ? quarantineRaw.map((row, index) =>
          mapSecurityAlert({ ...row, type: row?.type || 'PQC_QUARANTINE' }, index),
        )
      : mappedCombined.filter((row) => row.type === 'PQC_QUARANTINE')
  ).filter(Boolean)

  const insiderAlerts = (
    insiderRaw.length
      ? insiderRaw.map((row, index) =>
          mapSecurityAlert({ ...row, type: row?.type || 'INSIDER_MANIPULATION' }, index + 1000),
        )
      : mappedCombined.filter((row) => row.type === 'INSIDER_MANIPULATION')
  ).filter(Boolean)

  const byId = new Map()
  for (const row of [...quarantineAlerts, ...insiderAlerts, ...mappedCombined]) {
    if (!row?.id || byId.has(row.id)) continue
    byId.set(row.id, row)
  }
  const alerts = [...byId.values()]

  const totalsSource =
    source?.totals ||
    source?.counts ||
    payload?.totals ||
    payload?.counts ||
    {}
  const quarantineTotal = Number(
    totalsSource.quarantine ??
      totalsSource.pqc ??
      totalsSource.PQC_QUARANTINE ??
      totalsSource.quarantineAlerts ??
      alerts.filter((row) => row.type === 'PQC_QUARANTINE').length,
  )
  const insiderTotal = Number(
    totalsSource.insider ??
      totalsSource.insiderManipulation ??
      totalsSource.INSIDER_MANIPULATION ??
      totalsSource.insiderAlerts ??
      alerts.filter((row) => row.type === 'INSIDER_MANIPULATION').length,
  )
  const total = Number(totalsSource.total ?? totalsSource.all ?? alerts.length)

  return {
    alerts,
    quarantineAlerts: alerts.filter((row) => row.type === 'PQC_QUARANTINE'),
    insiderAlerts: alerts.filter((row) => row.type === 'INSIDER_MANIPULATION'),
    totals: {
      quarantine: Number.isFinite(quarantineTotal)
        ? quarantineTotal
        : alerts.filter((row) => row.type === 'PQC_QUARANTINE').length,
      insider: Number.isFinite(insiderTotal)
        ? insiderTotal
        : alerts.filter((row) => row.type === 'INSIDER_MANIPULATION').length,
      total: Number.isFinite(total) ? total : alerts.length,
    },
  }
}

/**
 * POST View Rooftop — returns short-lived token for /api/dealership/* as that dealer.
 */
export async function viewRooftop(dealershipId) {
  const payload = await apiRequest(
    `/api/super-admin/billing/rooftops/${encodeURIComponent(dealershipId)}/view`,
    { method: 'POST' },
  )
  const data = extractItem(payload, ['view', 'session', 'data']) || payload?.data || payload
  const token = textValue(
    data?.token || data?.accessToken || data?.viewToken || data?.view_token || payload?.token,
  )
  if (!token) {
    throw new ApiError('View Rooftop did not return a token.', 500, payload)
  }
  return {
    token,
    dealershipId: String(
      data?.dealershipId || data?.dealership_id || dealershipId,
    ),
    dealershipName: textValue(
      data?.dealershipName ||
        data?.dealership_name ||
        data?.name ||
        data?.dealership ||
        '',
    ),
    expiresAt: data?.expiresAt || data?.expires_at || null,
    message: textValue(payload?.message || data?.message),
  }
}

const superAdminBillingService = {
  getBillingRooftops,
  getBillingRooftop,
  getRooftopSoldCars,
  getSoldCarProof,
  getPendingReview,
  approvePendingReview,
  voidPendingReview,
  getSecurityAlerts,
  exportBillingCsv,
  viewRooftop,
}

export default superAdminBillingService
