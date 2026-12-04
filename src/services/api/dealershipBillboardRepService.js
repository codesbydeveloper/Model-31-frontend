import { apiRequest } from './http'
import { extractItem, extractList, textValue } from './payload'

function boolFlag(value, fallback = true) {
  if (typeof value === 'boolean') return value
  if (value == null || value === '') return fallback
  return value === 1 || value === '1' || String(value).toLowerCase() === 'true'
}

function mapLinkRow(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const code = textValue(raw.code || raw.repCode || raw.rep_code) || 'DEALER'
  const id = raw.id || raw.salespersonId || raw.salesperson_id || code || `rep_${index}`
  return {
    id: String(id),
    salespersonId: raw.salespersonId || raw.salesperson_id || (code === 'DEALER' ? null : id),
    name: textValue(raw.name) || (code === 'DEALER' ? 'Dealership' : code),
    code,
    isActive: code === 'DEALER' ? true : boolFlag(raw.isActive ?? raw.is_active, true),
    phone: textValue(raw.phone),
    smsBody: textValue(raw.sms_body || raw.smsBody),
    smsLink: textValue(raw.sms_link || raw.sms_deep_link || raw.smsLink || raw.link),
    qrCodeUrl: textValue(raw.qr_code_url || raw.qrCodeUrl || raw.qr),
    leadCount: Number(raw.leadCount ?? raw.lead_count ?? 0) || 0,
  }
}

export async function getBillboardReps() {
  const payload = await apiRequest('/api/dealership/billboard-reps')
  const data = extractItem(payload, ['data']) || payload?.data || payload || {}
  const dealer = mapLinkRow(data.dealer || data.dealerLink || { code: 'DEALER', name: 'Dealership' })
  const reps = extractList(data, ['reps', 'salespeople'])
    .map(mapLinkRow)
    .filter((row) => row && row.code !== 'DEALER')

  return {
    dealershipId: textValue(data.dealership_id || data.dealershipId),
    dealershipName: textValue(data.dealership_name || data.dealershipName),
    phone: textValue(data.phone || data.display_phone || dealer?.phone),
    displayPhone: textValue(data.display_phone || data.displayPhone || data.phone),
    dealer,
    reps,
  }
}

export async function setBillboardRepActive(salespersonId, isActive) {
  const payload = await apiRequest(
    `/api/dealership/billboard-reps/${encodeURIComponent(salespersonId)}/active`,
    {
      method: 'PATCH',
      body: { isActive: Boolean(isActive) },
    },
  )
  const data = extractItem(payload, ['data']) || payload?.data || payload || {}
  return {
    message: textValue(payload?.message || data.message) || (isActive ? 'Set to Active' : 'Set to Inactive'),
    dealer: mapLinkRow(data.dealer),
    reps: extractList(data, ['reps']).map(mapLinkRow).filter(Boolean),
    rep: mapLinkRow(data.rep),
  }
}

const dealershipBillboardRepService = {
  getBillboardReps,
  setBillboardRepActive,
}

export default dealershipBillboardRepService
