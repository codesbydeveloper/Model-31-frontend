import { apiRequest } from './http'
import { extractList, extractItem, textValue, formatStamp } from './payload'

function num(value, fallback = 0) {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

function mapReviewFlag(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: String(raw.id || raw.flagId || raw._id || `flag_${index}`),
    dealershipId: String(
      raw.dealershipId || raw.dealership_id || raw.dealerId || raw.dealer_id || '',
    ),
    dealershipName:
      textValue(raw.dealershipName || raw.dealership_name || raw.dealerName) || '—',
    leadId: String(raw.leadId || raw.lead_id || ''),
    channel: textValue(raw.channel) || 'sms',
    messageText: textValue(
      raw.messageText || raw.message_text || raw.text || raw.message,
    ),
    toxicityScore: num(raw.toxicityScore ?? raw.toxicity_score, 0),
    status: textValue(raw.status || 'open').toLowerCase() || 'open',
    reason: textValue(raw.reason || raw.reasonCode || raw.reason_code),
    createdAt: formatStamp(raw.createdAt || raw.created_at),
  }
}

function mapAlertItem(raw, index = 0, kind = 'drift') {
  if (!raw || typeof raw !== 'object') return null
  return {
    id: String(raw.id || raw._id || `${kind}_${index}`),
    kind,
    dealershipId: String(
      raw.dealershipId || raw.dealership_id || raw.dealerId || raw.dealer_id || '',
    ),
    dealershipName:
      textValue(raw.dealershipName || raw.dealership_name || raw.dealerName) || '—',
    title:
      textValue(raw.title || raw.label || raw.type || raw.alertType) ||
      (kind === 'insider' ? 'Insider alert' : 'Drift alert'),
    message: textValue(
      raw.message || raw.summary || raw.detail || raw.description || raw.reason,
    ),
    createdAt: formatStamp(raw.createdAt || raw.created_at || raw.detectedAt),
  }
}

/**
 * GET /api/super-admin/billing/screen4/security-status
 */
export async function getScreen4SecurityStatus(dealershipId = '') {
  const params = new URLSearchParams()
  if (dealershipId) params.set('dealershipId', dealershipId)
  const query = params.toString()
  const payload = await apiRequest(
    `/api/super-admin/billing/screen4/security-status${query ? `?${query}` : ''}`,
  )
  const source =
    extractItem(payload, ['securityStatus', 'status', 'data', 'pqc']) ||
    payload?.data ||
    payload
  const pqc = source?.pqc && typeof source.pqc === 'object' ? source.pqc : source
  return {
    ready: Boolean(
      pqc?.ready ?? pqc?.pqcReady ?? source?.ready ?? source?.pqcReady,
    ),
    activeKeyVersion:
      textValue(
        pqc?.activeKeyVersion ||
          pqc?.active_key_version ||
          pqc?.pqcKeyVersion ||
          source?.activeKeyVersion ||
          'v1',
      ) || 'v1',
    ledgerSignedCount: num(
      pqc?.ledgerSignedCount ??
        pqc?.ledger_signed_count ??
        source?.ledgerSignedCount ??
        source?.ledger_signed_count,
    ),
    auditSignedCount: num(
      pqc?.auditSignedCount ??
        pqc?.audit_signed_count ??
        source?.auditSignedCount ??
        source?.audit_signed_count,
    ),
    message: textValue(source?.message || pqc?.message),
  }
}

/**
 * GET /api/super-admin/billing/screen4/review-flags
 */
export async function getScreen4ReviewFlags({
  dealershipId = '',
  status = 'open',
} = {}) {
  const params = new URLSearchParams()
  if (dealershipId) params.set('dealershipId', dealershipId)
  if (status) params.set('status', status)
  const payload = await apiRequest(
    `/api/super-admin/billing/screen4/review-flags?${params.toString()}`,
  )
  const source =
    extractItem(payload, ['flags', 'reviewFlags', 'data']) || payload?.data || payload
  return extractList(source, ['items', 'flags', 'rows'])
    .map(mapReviewFlag)
    .filter(Boolean)
}

/**
 * PATCH /api/super-admin/billing/screen4/review-flags/:id
 */
export async function markScreen4ReviewFlag(flagId, status = 'reviewed') {
  const payload = await apiRequest(
    `/api/super-admin/billing/screen4/review-flags/${encodeURIComponent(flagId)}`,
    {
      method: 'PATCH',
      body: { status },
    },
  )
  return {
    message: textValue(payload?.message || payload?.data?.message) || 'Flag updated.',
  }
}

/**
 * POST/GET /api/super-admin/billing/screen4/verify-chain
 */
export async function verifyScreen4Chain(dealershipId) {
  const id = String(dealershipId || '').trim()
  if (!id) throw new Error('Select a rooftop to verify.')

  let payload
  try {
    payload = await apiRequest('/api/super-admin/billing/screen4/verify-chain', {
      method: 'POST',
      body: { dealershipId: id },
    })
  } catch (err) {
    if (err?.status && err.status !== 404 && err.status !== 405) throw err
    payload = await apiRequest(
      `/api/super-admin/billing/screen4/verify-chain?dealershipId=${encodeURIComponent(id)}`,
    )
  }

  const source =
    extractItem(payload, ['result', 'verification', 'data', 'chain']) ||
    payload?.data ||
    payload
  const valid = Boolean(source?.valid ?? source?.ok ?? source?.isValid)
  const statusLabel =
    textValue(source?.statusLabel || source?.status_label || source?.status) ||
    (valid ? 'valid' : 'broken')
  return {
    valid,
    statusLabel: statusLabel.toLowerCase().includes('valid') ? 'valid' : statusLabel,
    verifiedCount: num(source?.verifiedCount ?? source?.verified_count),
    brokenAtId: source?.brokenAtId ?? source?.broken_at_id ?? null,
    reason: textValue(source?.reason || source?.message),
  }
}

/**
 * GET /api/super-admin/billing/screen4/drift-insider
 */
export async function getScreen4DriftInsider(dealershipId = '') {
  const params = new URLSearchParams()
  if (dealershipId) params.set('dealershipId', dealershipId)
  const query = params.toString()
  const payload = await apiRequest(
    `/api/super-admin/billing/screen4/drift-insider${query ? `?${query}` : ''}`,
  )
  const source =
    extractItem(payload, ['alerts', 'data', 'driftInsider']) || payload?.data || payload

  const driftRaw = extractList(source, ['driftItems', 'drift', 'driftAlerts'])
  const insiderRaw = extractList(source, [
    'insiderItems',
    'insider',
    'insiderAlerts',
    'manipulation',
  ])
  const combinedRaw = extractList(source, ['items', 'rows', 'alerts'])

  const driftItems = (
    driftRaw.length
      ? driftRaw
      : combinedRaw.filter((row) =>
          String(row?.kind || row?.type || '').toLowerCase().includes('drift'),
        )
  )
    .map((row, index) => mapAlertItem(row, index, 'drift'))
    .filter(Boolean)

  const insiderItems = (
    insiderRaw.length
      ? insiderRaw
      : combinedRaw.filter((row) =>
          String(row?.kind || row?.type || '')
            .toLowerCase()
            .includes('insider'),
        )
  )
    .map((row, index) => mapAlertItem(row, index + 1000, 'insider'))
    .filter(Boolean)

  return {
    driftItems,
    insiderItems,
    items: [...driftItems, ...insiderItems],
  }
}

/**
 * GET /api/super-admin/billing/screen4/pilot-report?dealershipId=&days=30|37
 */
export async function getScreen4PilotReport({ dealershipId, days = 30 } = {}) {
  const id = String(dealershipId || '').trim()
  if (!id) throw new Error('Select a rooftop first.')
  const windowDays = Number(days) === 37 ? 37 : 30
  const params = new URLSearchParams({
    dealershipId: id,
    days: String(windowDays),
  })
  const payload = await apiRequest(
    `/api/super-admin/billing/screen4/pilot-report?${params.toString()}`,
  )
  const source =
    extractItem(payload, ['report', 'pilotReport', 'data']) || payload?.data || payload
  const numbers = source?.numbers && typeof source.numbers === 'object' ? source.numbers : source
  const scorecard =
    source?.scorecard && typeof source.scorecard === 'object' ? source.scorecard : source

  const verifiedCarsSold = num(
    numbers?.verifiedCarsSold ?? numbers?.verified_cars_sold ?? scorecard?.verifiedCarsSold,
  )
  const totalBillingUsd = num(
    scorecard?.totalBillingUsd ??
      scorecard?.total_billing_usd ??
      numbers?.totalBillingUsd ??
      verifiedCarsSold * 31,
  )
  const estimatedGross = num(
    scorecard?.estimatedGrossProfitUsd ??
      scorecard?.estimated_gross_profit_usd ??
      scorecard?.estimatedGross ??
      verifiedCarsSold * 2500,
  )

  return {
    dealershipId: id,
    dealershipName:
      textValue(
        source?.dealershipName ||
          source?.dealership_name ||
          scorecard?.dealershipName ||
          scorecard?.dealership,
      ) || id,
    days: windowDays,
    periodLabel:
      textValue(source?.periodLabel || source?.period || scorecard?.periodLabel) ||
      `Last ${windowDays} days`,
    preparedFor: textValue(scorecard?.preparedFor || scorecard?.prepared_for),
    numbers: {
      avgSpeedToLeadSec: num(
        numbers?.avgSpeedToLeadSec ?? numbers?.avg_speed_to_lead_sec,
      ),
      twoWayReplyRatePct: num(
        numbers?.twoWayReplyRatePct ?? numbers?.two_way_reply_rate_pct,
      ),
      hardAppointmentsSet: num(
        numbers?.hardAppointmentsSet ?? numbers?.hard_appointments_set,
      ),
      verifiedShowroomVisits: num(
        numbers?.verifiedShowroomVisits ?? numbers?.verified_showroom_visits,
      ),
      verifiedCarsSold,
      optOutRatePct: num(numbers?.optOutRatePct ?? numbers?.opt_out_rate_pct),
      oemFloorViolations: num(
        numbers?.oemFloorViolations ?? numbers?.oem_floor_violations,
      ),
      humanEscalationRatePct: num(
        numbers?.humanEscalationRatePct ?? numbers?.human_escalation_rate_pct,
      ),
    },
    scorecard: {
      verifiedCarsSold,
      estimatedGrossProfitUsd: estimatedGross,
      model31FeeUsd: totalBillingUsd,
      feeWaived: Boolean(scorecard?.feeWaived ?? scorecard?.fee_waived ?? true),
      netReturnMultiple:
        totalBillingUsd > 0
          ? Number((estimatedGross / totalBillingUsd).toFixed(1))
          : estimatedGross > 0
            ? '∞'
            : 0,
      nextSteps: Array.isArray(scorecard?.nextSteps)
        ? scorecard.nextSteps.map((item) => textValue(item)).filter(Boolean)
        : [
            'Approve Verified Sold Ledger',
            'Activate Standard Billing ($31 / verified sold unit)',
            'Optional: Enable Social Billboard QR/SMS links',
          ],
    },
  }
}

const superAdminScreen4Service = {
  getScreen4SecurityStatus,
  getScreen4ReviewFlags,
  markScreen4ReviewFlag,
  verifyScreen4Chain,
  getScreen4DriftInsider,
  getScreen4PilotReport,
}

export default superAdminScreen4Service
