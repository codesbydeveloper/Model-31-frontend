import { API_BASE_URL } from '../../config/api'
import { withLoading } from '../../context/loadingStore'
import { apiRequest, ApiError, getAuthToken } from './http'
import { extractItem, extractList, extractPagination, textValue, formatStamp } from './payload'

function mapCrm(raw) {
  if (!raw || typeof raw !== 'object') return null
  const activity = extractList(raw.activity || raw.events || raw.recentActivity, [])
  return {
    crmName: textValue(raw.crmName || raw.name || raw.provider) || 'CRM',
    status: textValue(raw.status || raw.connectionStatus) || 'CONNECTED',
    lastSync: formatStamp(raw.lastSync || raw.updatedAt) || '—',
    leadsSynced: Number(raw.leadsSynced ?? raw.leads ?? 0) || 0,
    customersSynced: Number(raw.customersSynced ?? raw.customers ?? 0) || 0,
    appointmentsSynced: Number(raw.appointmentsSynced ?? raw.appointments ?? 0) || 0,
    soldDealsSynced: Number(raw.soldDealsSynced ?? raw.soldDeals ?? raw.sold ?? 0) || 0,
    syncErrors: Number(raw.syncErrors ?? raw.errors ?? 0) || 0,
    activity: activity.map((item, index) => ({
      id: item.id || item._id || `crm_act_${index}`,
      event: textValue(item.event || item.message || item.type) || 'Sync event',
      status: textValue(item.status) || 'Success',
      crm: textValue(item.crm || raw.crmName),
      time: formatStamp(item.time || item.createdAt) || '—',
    })),
  }
}

export async function getDealershipCrm() {
  const payload = await apiRequest('/api/dealership/crm')
  return mapCrm(extractItem(payload, ['crm']) || payload)
}

export async function syncDealershipCrm() {
  const payload = await apiRequest('/api/dealership/crm/sync', { method: 'POST' })
  return mapCrm(extractItem(payload, ['crm'])) || true
}

function mapBdcLead(raw) {
  if (!raw || typeof raw !== 'object') return null
  const status = textValue(raw.status) || 'NEW'
  const sold = status.toUpperCase() === 'CLOSED'
  return {
    id: raw.id || raw._id,
    name: textValue(raw.customerName || raw.name),
    phone: textValue(raw.customerPhone || raw.phone),
    vehicle: textValue(raw.vehicleInterest || raw.vehicle),
    tradeIn: textValue(raw.tradeIn || raw.trade_in) || '—',
    status,
    canMarkSold: raw.canMarkSold === undefined ? !sold : Boolean(raw.canMarkSold),
  }
}

export async function getBdcLeads({ page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const payload = await apiRequest(`/api/dealership/leads?${params.toString()}`)
  const items = extractList(payload, ['leads']).map(mapBdcLead).filter((lead) => lead?.id)
  return {
    items,
    ...extractPagination(payload, { page, limit, itemCount: items.length }),
  }
}

function uploadFile(path, file) {
  const body = new FormData()
  body.append('file', file)
  return apiRequest(path, { method: 'POST', body })
}

function rowReportFrom(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload
  const items = extractList(payload, ['rowReport']).length
    ? extractList(payload, ['rowReport'])
    : extractList(data, ['rowReport'])
  if (items.length) {
    return items
      .map((item) => {
        if (typeof item === 'string') return item
        if (!item || typeof item !== 'object') return ''
        const text = textValue(
          item.message || item.report || item.detail || item.reason || item.status || item.why,
        )
        const row = item.row ?? item.rowNumber ?? item.line ?? item.rowIndex
        if (row != null && text && !/^row\s/i.test(text)) return `Row ${row}: ${text}`
        return text || (row != null ? `Row ${row}` : '')
      })
      .filter(Boolean)
  }
  const single = textValue(payload?.rowReport || data?.rowReport)
  return single ? [single] : []
}

function uploadResult(payload, fallbackMessage) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload
  return {
    message:
      textValue(payload?.message || data?.message) || fallbackMessage,
    rowReport: rowReportFrom(payload),
    outreachQueued: Boolean(data?.outreachQueued ?? data?.outreach_queued),
    outreachMessage: textValue(data?.outreachMessage || data?.outreach_message),
  }
}

function mapVerifiedSoldBlock(raw) {
  if (!raw || typeof raw !== 'object') return null
  const items = extractList(raw, ['items', 'rows', 'sales', 'sold'])
    .map(mapSoldAttribution)
    .filter((row) => row?.id)
  const total = Number(raw.total ?? raw.count ?? items.length) || 0
  const totalFeeRaw = Number(raw.totalFee ?? raw.total_fee ?? raw.feeTotal)
  return {
    items,
    total,
    totalFee: Number.isFinite(totalFeeRaw)
      ? formatFeeUsd(totalFeeRaw)
      : formatFeeUsd(total * 31),
    listUrl:
      normalizePath(raw.listUrl || raw.list_url || raw.listPath) ||
      '/api/dealership/crm/verified-sold',
    exportUrl:
      normalizePath(raw.exportUrl || raw.export_url || raw.exportPath) ||
      '/api/dealership/crm/verified-sold/export',
  }
}

function parseCrmHubPayload(payload) {
  const source =
    extractItem(payload, ['hub', 'crmHub', 'csvHub', 'data']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)

  const blocksRaw = Array.isArray(source?.blocks)
    ? source.blocks
    : Array.isArray(source?.items)
      ? source.items
      : []

  const fallback = defaultHubBlocks()
  const blocks = blocksRaw.length
    ? blocksRaw.map((block, index) => mapHubBlock(block, index, fallback)).filter(Boolean)
    : fallback

  const verifiedSold = mapVerifiedSoldBlock(
    source?.verifiedSold ||
      source?.verified_sold ||
      source?.verifiedSoldCars ||
      payload?.verifiedSold ||
      payload?.verified_sold,
  )

  return { blocks, verifiedSold }
}

/** Screen 3 — hub metadata: 3 blocks + optional verifiedSold summary. */
export async function getCrmHub() {
  const paths = ['/api/dealership/crm/csv-hub', '/api/dealership/crm/hub']
  let lastError = null

  for (const path of paths) {
    try {
      const payload = await apiRequest(path)
      return parseCrmHubPayload(payload)
    } catch (err) {
      lastError = err
      if (err?.status && err.status !== 404) throw err
    }
  }

  if (lastError && lastError.status && lastError.status !== 404) throw lastError
  return { blocks: defaultHubBlocks(), verifiedSold: null }
}

function defaultHubBlocks() {
  return [
    {
      id: 'inventory',
      title: 'Inventory',
      summary: 'Cars currently on the lot. Uploaded vehicles show on the Billboard.',
      requiredColumns: ['vin', 'year', 'make', 'model', 'price'],
      optionalColumns: [
        'trim',
        'mileage',
        'color',
        'stock_number',
        'image_url',
        'floor_price',
        'oem_map_price',
      ],
      note:
        'Optional: floor_price (dealer floor / min) and oem_map_price (manufacturer MAP). AI replies never quote below the higher of these; $ prices also append the Settings OEM disclaimer. Sample CSV includes both.',
      samplePath: '/api/dealership/crm/inventory/sample',
      uploadPath: '/api/dealership/crm/inventory/upload',
      sampleFilename: 'sample-inventory.csv',
    },
    {
      id: 'leads',
      title: 'Old leads',
      summary:
        'Past buyer list. Rows without consent are imported but not texted. Consented rows queue outreach at 2 msgs/sec, 8 AM–9 PM only.',
      requiredColumns: ['name', 'phone', 'vehicle_interest'],
      optionalColumns: [
        'email',
        'trade_in',
        'tcpa_consent_status',
        'consent_timestamp',
        'consent_source',
        'consent_ip_or_signature',
      ],
      note: 'No consent = imported, but no automatic text. Sample CSV includes consent columns.',
      samplePath: '/api/dealership/crm/leads/sample',
      uploadPath: '/api/dealership/crm/leads/upload',
      sampleFilename: 'sample-leads.csv',
    },
    {
      id: 'sold',
      title: 'Sold',
      summary: 'Cars sold that day. Removes the car from the Billboard and counts the $31 when matched.',
      requiredColumns: ['buyer_name', 'buyer_phone', 'vin', 'sold_date'],
      optionalColumns: [],
      note: '',
      samplePath: '/api/dealership/crm/sold/sample',
      uploadPath: '/api/dealership/crm/sold/upload',
      sampleFilename: 'sample-sold.csv',
    },
  ]
}

function mapHubBlock(raw, index, fallback) {
  if (!raw || typeof raw !== 'object') return null
  const id = textValue(raw.id || raw.key || raw.type || raw.slug).toLowerCase()
  const matched =
    fallback.find((block) => block.id === id) ||
    fallback.find((block) =>
      textValue(raw.title || raw.name)
        .toLowerCase()
        .includes(block.id === 'leads' ? 'lead' : block.id),
    ) ||
    fallback[index] ||
    fallback[0]

  const required =
    extractStringList(raw.requiredColumns || raw.required_columns || raw.required || raw.columns) ||
    matched.requiredColumns
  let optional =
    extractStringList(
      raw.optionalColumns ||
        raw.optional_columns ||
        raw.optional ||
        raw.columns?.optional ||
        raw.helpColumns,
    ) || matched.optionalColumns

  // Step 11 — keep floor_price + oem_map_price visible even if hub omits them
  if (matched.id === 'inventory') {
    const extras = ['floor_price', 'oem_map_price']
    optional = [...new Set([...(optional || []), ...extras])]
  }

  const note =
    textValue(
      raw.helpText ||
        raw.help_text ||
        raw.notes ||
        raw.note ||
        raw.help ||
        raw.columnHelp ||
        raw.column_help,
    ) || matched.note

  return {
    id: matched.id,
    title: textValue(raw.title || raw.name || raw.label) || matched.title,
    summary: textValue(raw.summary || raw.description || raw.hint) || matched.summary,
    requiredColumns: required,
    optionalColumns: optional,
    note,
    samplePath: normalizePath(raw.sampleUrl || raw.samplePath || raw.sample) || matched.samplePath,
    uploadPath: normalizePath(raw.uploadUrl || raw.uploadPath || raw.upload) || matched.uploadPath,
    sampleFilename: textValue(raw.sampleFilename || raw.filename) || matched.sampleFilename,
  }
}

function extractStringList(value) {
  if (!value) return null
  if (Array.isArray(value)) {
    const list = value
      .map((item) => {
        if (typeof item === 'string') return item.trim()
        if (item && typeof item === 'object') {
          return textValue(item.name || item.key || item.column || item.field || item.label)
        }
        return ''
      })
      .filter(Boolean)
    return list.length ? list : null
  }
  if (typeof value === 'string') {
    const list = value
      .split(/[,|]/)
      .map((part) => part.trim())
      .filter(Boolean)
    return list.length ? list : null
  }
  return null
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

export async function uploadCrmBlock(uploadPath, file) {
  const payload = await uploadFile(uploadPath, file)
  return uploadResult(payload, 'Upload complete.')
}

/** @deprecated prefer uploadCrmBlock with hub uploadPath */
export async function uploadBdcLeads(file) {
  const payload = await uploadFile('/api/dealership/crm/leads/upload', file)
  return uploadResult(payload, 'Leads uploaded.')
}

export async function uploadBdcInventory(file) {
  const payload = await uploadFile('/api/dealership/crm/inventory/upload', file)
  return uploadResult(payload, 'Inventory uploaded.')
}

export async function markBdcLeadSold(id) {
  const payload = await apiRequest(
    `/api/dealership/crm/leads/${encodeURIComponent(id)}/mark-sold`,
    { method: 'POST' },
  )
  return textValue(payload?.message) || 'Lead marked sold.'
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

async function downloadSample(path, fallbackName) {
  const token = getAuthToken()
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
    downloadBlob(await response.blob(), match?.[1] || fallbackName)
  })
}

export function downloadCrmSample(samplePath, filename) {
  return downloadSample(samplePath, filename || 'sample.csv')
}

export function downloadBdcLeadsSample() {
  return downloadSample('/api/dealership/crm/leads/sample', 'sample-leads.csv')
}

export function downloadBdcInventorySample() {
  return downloadSample('/api/dealership/crm/inventory/sample', 'sample-inventory.csv')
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

function mapSoldCharge(raw, index) {
  if (!raw || typeof raw !== 'object') return null
  const amount = Number(raw.amount ?? raw.charge ?? 31)
  return {
    id: String(raw.id || raw._id || `sold_${index}`),
    buyerName: textValue(raw.buyerName || raw.buyer_name || raw.customerName || raw.name) || '—',
    buyerPhone: textValue(raw.buyerPhone || raw.buyer_phone || raw.phone) || '—',
    vin: textValue(raw.vin) || '—',
    soldDate: formatSoldDate(raw.soldDate || raw.sold_date || raw.saleDate || raw.sale_date),
    amount: Number.isFinite(amount) ? amount : 31,
  }
}

export async function getBdcSoldCharges({ page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const payload = await apiRequest(`/api/dealership/crm/sold?${params.toString()}`)
  const items = extractList(payload, ['charges', 'sold', 'sales'])
    .map(mapSoldCharge)
    .filter((row) => row?.id)
  return {
    items,
    ...extractPagination(payload, { page, limit, itemCount: items.length }),
  }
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

function formatAutoApprovesOn(value) {
  const text = textValue(value)
  if (!text) return ''
  if (/auto-approves/i.test(text)) return text
  const date = new Date(text.length === 10 ? `${text}T00:00:00` : text)
  if (Number.isNaN(date.getTime())) return text
  return `Auto-approves on ${date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })}`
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

/** Maps one row from sold_attribution_log. */
function mapSoldAttribution(raw, index) {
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
  const pendingBadge = textValue(raw.pendingBadge || raw.pending_badge)
  const isPending = Boolean(
    raw.canApprove ||
      raw.canDispute ||
      pendingBadge ||
      paymentStatus === 'pending_review' ||
      String(raw.status || '').toLowerCase().includes('pending'),
  )
  const autoApprovesOn = formatAutoApprovesOn(
    raw.autoApprovesOn || raw.auto_approves_on || raw.autoApproveAt || raw.auto_approve_at,
  )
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
    vinVehicle: vehicleTitle ? `${vin} · ${vehicleTitle}` : vin,
    source: sourceBadge,
    sourceBadge,
    paymentStatus,
    paymentStatusLabel: paymentStatusLabel(paymentStatus),
    fingerprint,
    visitType: visitTypeLabel(raw),
    buyerConfirmed: buyerConfirmedOf(raw),
    attributionTier: attributionTierCode(raw) || inlineProof?.attributionTier || '',
    attributionTierLabel: tierLabel,
    pendingBadge: pendingBadge || (isPending ? '🟨 Pending' : ''),
    isPending,
    canApprove: Boolean(raw.canApprove ?? raw.can_approve ?? isPending),
    canDispute: Boolean(raw.canDispute ?? raw.can_dispute ?? isPending),
    autoApprovesOn,
    proofUrl: textValue(raw.proofUrl || raw.proof_url),
    proof: inlineProof,
    hasProof: Boolean(
      fingerprint ||
        inlineProof?.fingerprint ||
        raw.proof ||
        raw.proofJson ||
        raw.proof_json ||
        textValue(raw.proofUrl || raw.proof_url),
    ),
    feeUsd: formatFeeUsd(raw.feeUsd ?? raw.fee_usd ?? raw.fee ?? raw.amount ?? 31),
  }
}

/**
 * Step 4 — dealer-scoped Verified Sold Cars.
 * GET /api/dealership/crm/verified-sold?page=&limit=
 */
export async function getSoldAttributionLog({
  page = 1,
  limit = 50,
  listUrl = '/api/dealership/crm/verified-sold',
} = {}) {
  const path = normalizePath(listUrl) || '/api/dealership/crm/verified-sold'
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const payload = await apiRequest(`${path}?${params.toString()}`)
  const source =
    extractItem(payload, ['verifiedSold', 'data', 'log']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)

  const items = extractList(source, ['items', 'rows', 'sales', 'sold', 'log'])
    .map(mapSoldAttribution)
    .filter((row) => row?.id)

  const pagination = extractPagination(source?.pagination ? { ...payload, ...source } : payload, {
    page,
    limit,
    itemCount: items.length,
  })
  const totalFeeRaw = Number(
    source?.totalFee ?? source?.total_fee ?? payload?.totalFee ?? payload?.total_fee,
  )

  return {
    items,
    totalFee: Number.isFinite(totalFeeRaw)
      ? formatFeeUsd(totalFeeRaw)
      : formatFeeUsd((pagination.total || items.length) * 31),
    listUrl: path,
    exportUrl:
      normalizePath(source?.exportUrl || source?.export_url || payload?.exportUrl) ||
      '/api/dealership/crm/verified-sold/export',
    ...pagination,
  }
}

/** GET /api/dealership/crm/verified-sold/export → verified-sold-cars-YYYY-MM-DD.csv */
export async function exportSoldAttributionLog(
  exportUrl = '/api/dealership/crm/verified-sold/export',
) {
  const path = normalizePath(exportUrl) || '/api/dealership/crm/verified-sold/export'
  const today = new Date().toISOString().slice(0, 10)
  await downloadSample(path, `verified-sold-cars-${today}.csv`)
}

/**
 * STEP E — dealer proof for a billed VIN.
 * Tries path aliases; callers may also pass list-row proof as fallback.
 */
export async function getVerifiedSoldProof(vin, rowFallback = null) {
  const cleanVin = String(vin || '').trim()
  if (!cleanVin || cleanVin === '—') {
    if (rowFallback?.proof || rowFallback?.fingerprint) {
      return mapProof(rowFallback.proof?.raw || rowFallback) || rowFallback.proof
    }
    throw new ApiError('Missing VIN for proof lookup.', 400)
  }

  const encoded = encodeURIComponent(cleanVin)
  // Preferred: /verified-sold/:vin/proof — also supports ?vin= alias
  const attempts = [
    `/api/dealership/crm/verified-sold/${encoded}/proof`,
    `/api/dealership/crm/verified-sold/proof?vin=${encoded}`,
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

  // List payload often already has fingerprint / proof fields
  if (rowFallback?.proof || rowFallback?.fingerprint) {
    return mapProof(rowFallback.proof?.raw || rowFallback) || rowFallback.proof
  }

  throw lastError || new ApiError('Proof not found for this VIN.', 404)
}

/** STEP 6 — dealer approves pending → bill $31 */
export async function approveVerifiedSold(vin) {
  const payload = await apiRequest(
    `/api/dealership/crm/verified-sold/${encodeURIComponent(vin)}/approve`,
    { method: 'POST', body: {} },
  )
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

/** STEP 6 — dealer disputes pending → SA sees Disputed */
export async function disputeVerifiedSold(vin, reason = 'not our sale') {
  const payload = await apiRequest(
    `/api/dealership/crm/verified-sold/${encodeURIComponent(vin)}/dispute`,
    {
      method: 'POST',
      body: { reason: String(reason || 'not our sale') },
    },
  )
  return {
    message: textValue(payload?.message || payload?.data?.message) || 'Disputed — sent to Super Admin.',
  }
}

export async function uploadBdcSold(file) {
  const payload = await uploadFile('/api/dealership/crm/sold/upload', file)
  return uploadResult(payload, 'Sold file uploaded.')
}

export function downloadBdcSoldSample() {
  return downloadSample('/api/dealership/crm/sold/sample', 'sample-sold.csv')
}

const dealershipCrmService = {
  getDealershipCrm,
  syncDealershipCrm,
  getCrmHub,
  getBdcLeads,
  uploadCrmBlock,
  uploadBdcLeads,
  uploadBdcInventory,
  markBdcLeadSold,
  downloadCrmSample,
  downloadBdcLeadsSample,
  downloadBdcInventorySample,
  getBdcSoldCharges,
  getSoldAttributionLog,
  exportSoldAttributionLog,
  getVerifiedSoldProof,
  approveVerifiedSold,
  disputeVerifiedSold,
  uploadBdcSold,
  downloadBdcSoldSample,
}

export default dealershipCrmService
