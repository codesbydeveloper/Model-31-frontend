import { apiRequest } from './http'
import { mapLead } from './leadService'
import { extractList, extractItem, extractPagination } from './payload'

export async function getDealershipLeads({
  page = 1,
  limit = 10,
  search = '',
} = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  const query = String(search || '').trim()
  if (query) params.set('search', query)

  const payload = await apiRequest(`/api/dealership/leads?${params.toString()}`)
  const items = extractList(payload, ['leads']).map(mapLead).filter(Boolean)
  return {
    items,
    ...extractPagination(payload, { page, limit, itemCount: items.length }),
  }
}

export async function getDealershipLeadStatuses() {
  const payload = await apiRequest('/api/dealership/leads/statuses')
  const statuses = extractList(payload, ['statuses'])
  if (statuses.length) {
    return statuses
      .map((item) => {
        if (typeof item === 'string') return { value: item, label: item }
        const value = item?.value ?? item?.status ?? item?.name ?? item?.label
        if (!value) return null
        return { value: String(value), label: String(item.label ?? value) }
      })
      .filter(Boolean)
  }
  return extractList(payload, ['values']).map((value) => ({
    value: String(value),
    label: String(value),
  }))
}

export async function getDealershipLead(id) {
  const payload = await apiRequest(`/api/dealership/leads/${id}`)
  return mapLead(extractItem(payload, ['lead']))
}

export async function updateDealershipLeadStatus(id, status) {
  const payload = await apiRequest(`/api/dealership/leads/${id}/status`, {
    method: 'PATCH',
    body: { status },
  })
  return mapLead(extractItem(payload, ['lead'])) || true
}

export async function assignDealershipLead(id, salespersonId) {
  const payload = await apiRequest(`/api/dealership/leads/${id}/assign`, {
    method: 'PATCH',
    body: { salespersonId: salespersonId || null },
  })
  return mapLead(extractItem(payload, ['lead'])) || true
}

const dealershipLeadService = {
  getDealershipLeads,
  getDealershipLeadStatuses,
  getDealershipLead,
  updateDealershipLeadStatus,
  assignDealershipLead,
}

export default dealershipLeadService
