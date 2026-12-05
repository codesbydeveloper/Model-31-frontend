import { API_BASE_URL } from '../../config/api'
import { withLoading } from '../../context/loadingStore'
import { apiRequest, ApiError, getAuthToken } from './http'
import { extractList, extractItem, textValue } from './payload'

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

function mapRooftop(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const carsSold = Number(raw.carsSold ?? raw.cars_sold ?? raw.soldCount ?? raw.sold ?? 0) || 0
  const amountOwed = Number(
    raw.amountOwed ?? raw.amount_owed ?? raw.owed ?? raw.totalOwed ?? carsSold * 31,
  )
  const webhook = webhookHealthOf(raw)
  return {
    id: String(raw.id || raw.dealershipId || raw.dealership_id || `rooftop_${index}`),
    name: textValue(raw.name || raw.dealershipName || raw.dealership_name || raw.dealership) || 'Dealership',
    carsSold,
    amountOwed: Number.isFinite(amountOwed) ? amountOwed : carsSold * 31,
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

/** GET /api/super-admin/billing/export → downloads Billing CSV. */
export async function exportBillingCsv() {
  const token = getAuthToken()
  return withLoading(async () => {
    let response
    try {
      response = await fetch(`${API_BASE_URL}/api/super-admin/billing/export`, {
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
  exportBillingCsv,
  viewRooftop,
}

export default superAdminBillingService
