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

/** Screen 3 — hub metadata: 3 blocks + columns + sample/upload URLs. */
export async function getCrmHub() {
  const payload = await apiRequest('/api/dealership/crm/hub')
  const source =
    extractItem(payload, ['hub', 'crmHub', 'data']) ||
    (payload?.data && typeof payload.data === 'object' ? payload.data : payload)

  const blocksRaw = Array.isArray(source?.blocks)
    ? source.blocks
    : Array.isArray(source?.items)
      ? source.items
      : []

  const fallback = defaultHubBlocks()
  if (!blocksRaw.length) return fallback

  return blocksRaw
    .map((block, index) => mapHubBlock(block, index, fallback))
    .filter(Boolean)
}

function defaultHubBlocks() {
  return [
    {
      id: 'inventory',
      title: 'Inventory',
      summary: 'Cars currently on the lot. Uploaded vehicles show on the Billboard.',
      requiredColumns: ['vin', 'year', 'make', 'model', 'price'],
      optionalColumns: ['trim', 'mileage', 'color', 'stock_number', 'image_url'],
      note: '',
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
  const optional =
    extractStringList(raw.optionalColumns || raw.optional_columns || raw.optional) ||
    matched.optionalColumns

  return {
    id: matched.id,
    title: textValue(raw.title || raw.name || raw.label) || matched.title,
    summary: textValue(raw.summary || raw.description || raw.hint) || matched.summary,
    requiredColumns: required,
    optionalColumns: optional,
    note: textValue(raw.note || raw.help) || matched.note,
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
  uploadBdcSold,
  downloadBdcSoldSample,
}

export default dealershipCrmService
