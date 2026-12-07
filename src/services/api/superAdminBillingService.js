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

function mapSoldCar(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const vin = textValue(raw.vin) || '—'
  const vehicleTitle = textValue(
    raw.vehicleTitle || raw.vehicle_title || raw.vehicle || raw.title || raw.car,
  )
  return {
    id: String(raw.id || raw._id || `${vin}_${index}`),
    soldDate: formatSoldDate(
      raw.soldAt || raw.sold_at || raw.soldDate || raw.sold_date || raw.createdAt,
    ),
    buyerName: textValue(raw.buyerName || raw.buyer_name || raw.customerName || raw.name) || '—',
    buyerPhone: textValue(raw.buyerPhone || raw.buyer_phone || raw.phone) || '—',
    vin,
    vehicleTitle: vehicleTitle || '—',
    source: textValue(
      raw.attributionSource ||
        raw.attribution_source ||
        raw.source ||
        raw.sourceLabel ||
        raw.source_label,
    ) || '—',
    feeUsd: formatFeeUsd(raw.feeUsd ?? raw.fee_usd ?? raw.fee ?? raw.amount ?? 31),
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
  const reason = textValue(
    raw.reason ||
      raw.message ||
      raw.summary ||
      raw.detail ||
      raw.details ||
      raw.description ||
      raw.note ||
      raw.title,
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
    reason: reason || (type === 'INSIDER_MANIPULATION'
      ? 'Suspicious price / unauthorized discount'
      : 'Bad or held CSV row'),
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
  getSecurityAlerts,
  exportBillingCsv,
  viewRooftop,
}

export default superAdminBillingService
