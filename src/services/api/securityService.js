import { apiRequest } from './http'
import { extractList, textValue, formatStamp } from './payload'
import { ROLES } from '../../data/roles'

export function canManageSecurity(role) {
  return role === ROLES.SUPER_ADMIN || role === ROLES.DEALERSHIP_ADMIN
}

function itemsOf(payload) {
  return extractList(payload, ['items'])
}

function mapQuarantine(raw) {
  const reasons = Array.isArray(raw.reasons) ? raw.reasons.map((item) => textValue(item)).filter(Boolean) : []
  return {
    id: raw.id,
    stockNumber: textValue(raw.stockNumber || raw.stock_number),
    vehicle: textValue(raw.vehicle),
    vin: textValue(raw.vin),
    price: raw.price == null ? null : Number(raw.price),
    activePrice: raw.activePrice == null && raw.active_price == null ? null : Number(raw.activePrice ?? raw.active_price),
    reasons,
    source: textValue(raw.source),
    heldAt: formatStamp(raw.heldAt || raw.created_at),
    detail: textValue(raw.detail),
  }
}

export async function getQuarantine() {
  const payload = await apiRequest('/api/security/quarantine')
  return itemsOf(payload).map(mapQuarantine)
}

export async function approveQuarantine(id) {
  const payload = await apiRequest(`/api/security/quarantine/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
  })
  return textValue(payload?.message) || 'Inventory row approved for processing.'
}

export async function rejectQuarantine(id, note) {
  const payload = await apiRequest(`/api/security/quarantine/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    body: { note },
  })
  return textValue(payload?.message) || 'Inventory row rejected.'
}

export async function getAiControl() {
  const payload = await apiRequest('/api/security/ai-control')
  const paused = payload?.paused !== false
  return {
    paused,
    active: payload?.active === true && !paused,
    statusLabel: textValue(payload?.statusLabel) || (paused ? 'AI paused' : 'AI active'),
  }
}

export async function setAiControl(paused) {
  const payload = await apiRequest('/api/security/ai-control', {
    method: 'PUT',
    body: { paused: Boolean(paused) },
  })
  const nextPaused = payload?.paused !== false
  return {
    paused: nextPaused,
    active: payload?.active === true && !nextPaused,
    statusLabel: textValue(payload?.statusLabel) || (nextPaused ? 'AI paused' : 'AI active'),
  }
}

export async function getBatches() {
  const payload = await apiRequest('/api/security/batches')
  return itemsOf(payload).map((raw) => ({
    id: raw.id,
    fileName: textValue(raw.fileName || raw.source_name),
    status: textValue(raw.status),
    accepted: Number(raw.accepted) || 0,
    rejected: Number(raw.rejected) || 0,
    duplicates: Number(raw.duplicates) || 0,
    checksum: textValue(raw.checksum || raw.file_checksum),
    uploadedAt: formatStamp(raw.uploadedAt || raw.created_at),
    source: textValue(raw.source || raw.source_type),
    total: Number(raw.total) || 0,
  }))
}

export async function uploadSecureInventory(file) {
  const body = new FormData()
  body.append('file', file)
  const payload = await apiRequest('/api/security/inventory/secure-upload', {
    method: 'POST',
    body,
  })
  return textValue(payload?.message) || 'Inventory file uploaded.'
}

export async function getLocks() {
  const payload = await apiRequest('/api/security/locks')
  return itemsOf(payload).map((raw) => ({
    stockNumber: textValue(raw.stockNumber || raw.stock_number) || '—',
    vehicle: textValue(raw.vehicle) || '—',
    vin: textValue(raw.vin),
    customer: textValue(raw.customer || raw.customer_name) || '—',
    leadId: textValue(raw.leadId || raw.lead_id) || '—',
    expiresAt: formatStamp(raw.expiresAt || raw.locked_until),
    status: textValue(raw.status) || 'LOCKED',
    id: `${textValue(raw.vin)}-${textValue(raw.expiresAt || raw.locked_until)}-${textValue(raw.leadId || raw.lead_id)}`,
  }))
}

export async function getAudit() {
  const payload = await apiRequest('/api/security/audit')
  return itemsOf(payload).map((raw) => ({
    id: raw.id,
    occurredAt: formatStamp(raw.occurredAt || raw.created_at),
    eventType: textValue(raw.eventType || raw.action),
    details: textValue(raw.details),
    relatedRecord: textValue(raw.relatedRecord) || '—',
    actor: textValue(raw.actor) || 'system',
  }))
}

const securityService = {
  canManageSecurity,
  getQuarantine,
  approveQuarantine,
  rejectQuarantine,
  getAiControl,
  setAiControl,
  getBatches,
  uploadSecureInventory,
  getLocks,
  getAudit,
}

export default securityService
