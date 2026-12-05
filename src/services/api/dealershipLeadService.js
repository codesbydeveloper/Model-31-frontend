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

/** Manager reassign (Rule H) — updates salesperson + Billboard lock / source_code. */
export async function reassignDealershipLead(id, salespersonId) {
  const payload = await apiRequest(`/api/dealership/leads/${id}/reassign`, {
    method: 'PATCH',
    body: { salespersonId: salespersonId || null },
  })
  const lead = mapLead(extractItem(payload, ['lead']))
  return {
    message:
      payload?.message ||
      payload?.data?.message ||
      (salespersonId ? 'Lead reassigned.' : 'Lead moved to dealership pool.'),
    lead,
  }
}

/** Mark sold — $31 once; second click returns alreadySold / duplicate. */
export async function markDealershipLeadSold(id) {
  const payload = await apiRequest(`/api/dealership/leads/${encodeURIComponent(id)}/mark-sold`, {
    method: 'POST',
  })
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : payload
  const alreadySold = Boolean(data?.alreadySold || data?.already_sold || data?.duplicate)
  const charged = !alreadySold && data?.charged !== false
  return {
    alreadySold,
    charged,
    duplicate: Boolean(data?.duplicate || alreadySold),
    message:
      payload?.message ||
      data?.message ||
      (alreadySold ? 'Already marked sold — no second charge.' : 'Marked sold (+$31).'),
    lead: mapLead(extractItem(payload, ['lead'])),
  }
}

const dealershipLeadService = {
  getDealershipLeads,
  getDealershipLeadStatuses,
  getDealershipLead,
  updateDealershipLeadStatus,
  assignDealershipLead,
  reassignDealershipLead,
  markDealershipLeadSold,
}

export default dealershipLeadService
